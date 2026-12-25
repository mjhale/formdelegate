defmodule FormDelegateWeb.StripeHandler do
  @behaviour Stripe.WebhookHandler

  alias FormDelegate.Jobs.PaymentFailedEmail
  alias FormDelegate.{Plans, Plans.Plan}
  alias FormDelegate.{Subscriptions, Subscriptions.Subscription}

  require Logger

  @impl true
  def handle_event(%Stripe.Event{data: data, type: "customer.subscription.created"} = _event) do
    %{
      object:
        %Stripe.Subscription{
          items: %Stripe.List{
            data: _stripe_subscription_items
          }
        } = stripe_subscription
    } = data

    {:ok, %Subscription{} = _subscription} = upsert_subscription(stripe_subscription)

    :ok
  end

  @impl true
  def handle_event(%Stripe.Event{data: data, type: "invoice.paid"} = _event) do
    %{object: %Stripe.Invoice{} = stripe_invoice} = data

    {:ok, %Stripe.Subscription{} = stripe_subscription} =
      stripe_api().retrieve_subscription(invoice_subscription_id(stripe_invoice))

    {:ok, %Subscription{} = _subscription} = upsert_subscription(stripe_subscription)

    :ok
  end

  @impl true
  def handle_event(%Stripe.Event{data: data, type: "customer.subscription.deleted"} = _event) do
    %{object: %Stripe.Subscription{} = stripe_subscription} = data

    deactivate_subscription(stripe_subscription, "canceled")
  end

  @impl true
  def handle_event(%Stripe.Event{data: data, type: "customer.subscription.canceled"} = _event) do
    %{object: %Stripe.Subscription{} = stripe_subscription} = data

    deactivate_subscription(stripe_subscription, "canceled")
  end

  @impl true
  def handle_event(%Stripe.Event{data: data, type: "customer.subscription.updated"} = _event) do
    %{
      object:
        %Stripe.Subscription{
          items: %Stripe.List{
            data: _stripe_subscription_items
          }
        } = stripe_subscription
    } = data

    {:ok, %Subscription{} = _subscription} = upsert_subscription(stripe_subscription)

    :ok
  end

  @impl true
  def handle_event(%Stripe.Event{data: data, type: "invoice.payment_failed"} = _event) do
    notify_payment_failed(data)

    :ok
  end

  # Return HTTP 200 for unhandled events
  @impl true
  def handle_event(_event) do
    # IO.inspect(event.type)

    :ok
  end

  # Notification is best effort: a missing subscription or a queueing error must
  # not fail the webhook, or Stripe would retry an event that cannot succeed.
  defp notify_payment_failed(%{object: %Stripe.Invoice{id: invoice_id} = stripe_invoice}) do
    with subscription_id when is_binary(subscription_id) <-
           invoice_subscription_id(stripe_invoice),
         %Subscription{team_id: team_id} when not is_nil(team_id) <-
           Subscriptions.get_subscription(subscription_id) do
      %{team_id: team_id, invoice_id: invoice_id}
      |> PaymentFailedEmail.new()
      |> Oban.insert()
    else
      _missing ->
        Logger.warning("FD: No team found for failed invoice payment invoice_id=#{invoice_id}")
    end
  rescue
    error ->
      Logger.error("FD: Unable to queue payment failure notice: #{Exception.message(error)}")
  end

  defp notify_payment_failed(_data), do: :ok

  defp stripe_api do
    Application.get_env(:form_delegate, :stripe_api)
  end

  defp deactivate_subscription(%Stripe.Subscription{} = stripe_subscription, fallback_status) do
    case Subscriptions.get_subscription(stripe_subscription.id) do
      nil ->
        :ok

      %Subscription{} = subscription ->
        attrs =
          %{stripe_subscription_status: stripe_subscription.status || fallback_status}
          |> maybe_put_ends_at(subscription_period_end(stripe_subscription))

        {:ok, %Subscription{} = _subscription} =
          Subscriptions.update_subscription(subscription, attrs)

        :ok
    end
  end

  defp upsert_subscription(%Stripe.Subscription{} = stripe_subscription) do
    # Assumes a subscription only has one active subscription item.
    %Stripe.SubscriptionItem{} = subscription_item = Enum.at(stripe_subscription.items.data, 0)
    %Plan{} = plan = resolve_plan!(subscription_item)

    attrs =
      %{
        stripe_subscription_id: stripe_subscription.id,
        stripe_subscription_status: stripe_subscription.status,
        team_id: stripe_subscription.metadata["team_id"],
        plan_id: plan.id
      }
      |> maybe_put_ends_at(subscription_period_end(stripe_subscription))

    case Subscriptions.get_subscription(stripe_subscription.id) do
      nil ->
        Subscriptions.create_subscription(attrs)

      %Subscription{} = subscription ->
        attrs
        |> Map.drop([:stripe_subscription_id, :team_id])
        |> then(&Subscriptions.update_subscription(subscription, &1))
    end
  end

  # Stripe's current API stores billing periods on subscription items. The app
  # continues to support one active item per subscription.
  defp subscription_period_end(%Stripe.Subscription{
         items: %Stripe.List{data: [%Stripe.SubscriptionItem{current_period_end: ends_at} | _]}
       }),
       do: ends_at

  defp subscription_period_end(_subscription), do: nil

  defp invoice_subscription_id(%Stripe.Invoice{
         parent: %{subscription_details: %{subscription: id}}
       })
       when is_binary(id), do: id

  # Older webhook endpoint API versions still send the top-level field.
  defp invoice_subscription_id(%Stripe.Invoice{subscription: id}), do: id

  defp maybe_put_ends_at(attrs, current_period_end) when is_integer(current_period_end) do
    Map.put(attrs, :ends_at, DateTime.from_unix!(current_period_end, :second))
  end

  defp maybe_put_ends_at(attrs, _current_period_end), do: attrs

  defp resolve_plan!(%Stripe.SubscriptionItem{} = subscription_item) do
    plan =
      (stripe_price_id(subscription_item) &&
         Plans.get_plan_by(stripe_price_id: stripe_price_id(subscription_item))) ||
        (stripe_product_id(subscription_item) &&
           Plans.get_plan_by(stripe_product_id: stripe_product_id(subscription_item)))

    case plan do
      %Plan{} = plan ->
        plan

      nil ->
        raise "Unable to resolve local plan for Stripe subscription item #{inspect(subscription_item)}"
    end
  end

  defp stripe_price_id(%Stripe.SubscriptionItem{price: %Stripe.Price{id: id}}), do: id
  defp stripe_price_id(_subscription_item), do: nil

  defp stripe_product_id(%Stripe.SubscriptionItem{price: %Stripe.Price{product: product}})
       when is_binary(product),
       do: product

  defp stripe_product_id(%Stripe.SubscriptionItem{plan: %Stripe.Plan{product: product}})
       when is_binary(product),
       do: product

  defp stripe_product_id(_subscription_item), do: nil
end
