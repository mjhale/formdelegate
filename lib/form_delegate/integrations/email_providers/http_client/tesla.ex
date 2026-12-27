defmodule FormDelegate.Integrations.EmailProviders.HTTPClient.Tesla do
  @spec get(String.t(), [{String.t(), String.t()}]) ::
          {:ok, integer(), any()} | {:error, String.t()}
  def get(url, headers) do
    case Tesla.get(client(), url, headers: headers) do
      {:ok, %Tesla.Env{status: status, body: body}} -> {:ok, status, body}
      {:error, reason} -> {:error, "http request failed: #{inspect(reason)}"}
    end
  end

  @spec post(String.t(), [{String.t(), String.t()}], map()) ::
          {:ok, integer(), nil} | {:error, atom()}
  def post(url, headers, body) when is_map(body) do
    case Tesla.post(client(), url, body, headers: headers) do
      {:ok, %Tesla.Env{status: status}} ->
        {:ok, status, nil}

      {:error, reason} when reason in [:timeout, :connect_timeout, :recv_timeout] ->
        {:error, :timeout}

      {:error, reason} when reason in [:nxdomain, :nodata] ->
        {:error, :dns}

      {:error, _} ->
        {:error, :connection}
    end
  end

  defp client do
    Tesla.client([
      {Tesla.Middleware.JSON, decode_content_types: ["application/json"]}
    ])
  end
end
