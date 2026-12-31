defmodule FormDelegate.Submissions.SpamCampaign do
  @moduledoc """
  Compares message bodies to manually flagged spam on the same form.
  Signatures are used only in memory. Sender identity and link destinations
  contribute no words to the match.
  """

  alias FormDelegate.Submissions.SpamClassifier

  @min_bytes 40
  @max_bytes 4_096
  @url ~r/(?:https?:\/\/|www\.)[^\s<>]+/u
  @email ~r/(?:^|\s)\S+@\S+/u
  # Keep the currency marker, but let campaigns vary the payout or tracking ID.
  @word ~r/[\p{L}\p{M}]+|\p{Sc}(?=\s?\p{N})/u
  @offer ~r/(?:^|[.!?] )(?:reserve|claim|unlock|promote|sign up|try our)\b|\b(?:earn|get paid|reply yes)\b/u
  @request ~r/\b(?:how much|would like to know|could you|can you|please (?:send|tell))\b/u
  @pricing ~r/\b(?:prices?|pricing|quotes?|costs?|rates?)\b/u

  def min_bytes, do: @min_bytes
  def max_bytes, do: @max_bytes

  def signature(body) when is_binary(body) and byte_size(body) in @min_bytes..@max_bytes do
    text = SpamClassifier.normalize(body)
    without_links = String.replace(text, @url, " ")
    prose = String.replace(without_links, @email, " ")

    offer? = prose =~ @offer

    if offer? or not (prose =~ @request and prose =~ @pricing) do
      build_signature(prose, offer?, text != without_links)
    end
  end

  def signature(_), do: nil

  defp build_signature(prose, offer?, linked?) do
    # Generic portfolio notes and short questions often share wording. A
    # shorter match requires a linked offer, not just a link in a statement.
    linked_offer? = linked? and offer? and not String.contains?(prose, ["?", "؟", "¿"])
    min_pairs = if linked_offer?, do: 7, else: 13
    words = @word |> Regex.scan(prose) |> List.flatten()
    pairs = words |> Enum.chunk_every(2, 1, :discard) |> MapSet.new()

    if MapSet.size(pairs) >= min_pairs do
      %{pairs: pairs, offer_words: if(offer?, do: MapSet.new(words))}
    end
  end

  # Compare against the larger message so quoting the pitch in a much longer
  # support request does not count. One changed word breaks two adjacent pairs.
  # Only relax the pair threshold when both messages contain an offer and
  # retain at least three quarters of the same distinct words.
  def similar?(%{pairs: left} = a, %{pairs: right} = b) do
    shared = overlap(left, right)
    shared >= 0.8 or (shared >= 2 / 3 and overlap(a.offer_words, b.offer_words) >= 0.75)
  end

  def similar?(_, _), do: false

  defp overlap(%MapSet{} = left, %MapSet{} = right) do
    MapSet.size(MapSet.intersection(left, right)) / max(MapSet.size(left), MapSet.size(right))
  end

  defp overlap(_, _), do: 0
end
