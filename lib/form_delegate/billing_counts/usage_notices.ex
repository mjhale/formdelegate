defmodule FormDelegate.BillingCounts.UsageNotices do
  @moduledoc """
  Records plan-usage thresholds a team has reached and queues one email for each.

  The unique index on period, resource and threshold makes recording idempotent,
  so callers may report the same threshold any number of times.
  """

  alias FormDelegate.BillingCounts.{BillingCount, UsageNotice}
  alias FormDelegate.Jobs.UsageNoticeEmail
  alias FormDelegate.Repo

  @ranks %{ok: 0, warning: 1, over_limit: 2, blocked: 3}

  @doc """
  Returns the threshold newly reached when usage moves between two statuses, or
  nil when the status did not rise. Only the highest threshold is reported.
  """
  def crossed_threshold(before_status, after_status) do
    if Map.fetch!(@ranks, after_status) > Map.fetch!(@ranks, before_status),
      do: after_status,
      else: nil
  end

  @doc """
  Records the notice and queues its email unless it was already recorded for
  this billing period. `snapshot` carries `:used`, `:limit` and `:grace_limit`.
  """
  def record(%BillingCount{} = period, resource, threshold, snapshot) do
    notice =
      Repo.insert!(
        %UsageNotice{billing_count_id: period.id, resource: resource, threshold: threshold},
        on_conflict: :nothing,
        conflict_target: [:billing_count_id, :resource, :threshold]
      )

    if notice.id do
      %{
        team_id: period.team_id,
        billing_count_id: period.id,
        resource: resource,
        threshold: threshold,
        used: snapshot.used,
        limit: snapshot.limit,
        grace_limit: snapshot.grace_limit
      }
      |> UsageNoticeEmail.new()
      |> Oban.insert!()
    end

    :ok
  end
end
