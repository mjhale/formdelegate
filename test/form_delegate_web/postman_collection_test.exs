defmodule FormDelegateWeb.PostmanCollectionTest do
  use ExUnit.Case, async: true

  alias FormDelegateWeb.Router

  test "API routes dispatch to implemented controller actions" do
    for %{path: "/v1/" <> _rest, plug: controller, plug_opts: action} <-
          Phoenix.Router.routes(Router) do
      Code.ensure_loaded!(controller)

      assert function_exported?(controller, action, 2) or
               function_exported?(controller, action, 3),
             "Missing action #{inspect(controller)}.#{action}"
    end
  end

  test "Postman examples match the router and authentication pipeline" do
    collection = File.read!(".postman_collection.json") |> Jason.decode!()
    variables = Map.new(collection["variable"], &{&1["key"], &1["value"]})
    assert collection["auth"]["type"] == "bearer"

    for folder <- collection["item"], %{"request" => request} <- folder["item"] do
      url = String.replace(request["url"], "{{base_url}}", Map.fetch!(variables, "base_url"))
      uri = URI.parse(url)
      route = Phoenix.Router.route_info(Router, request["method"], uri.path, uri.host)

      assert route != :error, "Unknown route #{request["method"]} #{url}"
      public? = get_in(request, ["auth", "type"]) == "noauth"
      assert public? == :ensure_authenticated not in route.pipe_through, "Check auth for #{url}"

      if raw = get_in(request, ["body", "raw"]), do: Jason.decode!(raw)
    end
  end
end
