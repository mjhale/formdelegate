defmodule FormDelegate.Submissions.Solicitation do
  @moduledoc """
  Looks for offers and credential requests within a single normalized field.
  Prefer the most specific explanation for each kind of evidence.
  """

  @reported_quote ~r/\b(?:says|said|reads|received|i click(?:ed)?|i press(?:ed)?)[: ]+["“][^"”]+["”]/u
  @reported_prompt ~r/\b(?:instructions say|(?:page|site|screen) says)[: ]+(?:enter|confirm|verify) your password\b/u
  @buyer_question ~r/\b(?:how (?:do|can|should) (?:i|we)|do you (?:offer|provide|have)|(?:could|can) you (?:please )?(?:quote|tell|send me))\b[^.!?]{0,180}\?/u
  @commercial ~r/\b(?:guaranteed (?:profit|returns?|income)|double your (?:money|bitcoin)|claim your (?:prize|winnings)|earn money (?:fast|online)|cheap (?:viagra|cialis))\b/u
  @buy ~r/(?:^|[.!?:;] |>)(?:please )?buy (?:now|cheap)\b(?! button)/u
  @seo_offer ~r/\b(?:our|affordable|cheap|discounted|we (?:offer|provide)) seo (?:services|backlinks)\b|\bseo services (?:from|for) [$€£]\d/u
  @search_placement ~r/\b(?:i|we) (?:can|will) (?:get|put|rank) your (?:website|site|business)\b.{0,40}\b(?:first page|top \d+) (?:of|on) (?:google|bing)\b/u
  @credentials ~r/\b(?:send|enter|confirm|verify) (?:us |your )?(?:password|seed phrase|private key|credit card number)\b(?! (?:field|reset policy)\b)/u

  @large_payout ~r/
    (?<!\bi\s)\b(?:earn|make|get\spaid)\s(?:up\sto\s)?[$€£]\s?
    (?:
      \d{5,}|\d{2,3}[,.\s]\d{3}|\d{1,3}(?:[,.\s]\d{3}){2,}|\d+\smillion
      |\d{3}(?:\/|\s(?:a|an|per)\s)(?:day|hour)
      |\d[,.\s]?\d{3}(?:\/|\s(?:a|an|per)\s)(?:day|hour|week)
    )\b
  /ux
  @easy_task ~r/\b(?:read(?:ing)?|watch(?:ing)?|click(?:ing)?|tak(?:e|ing)|complet(?:e|ing)) (?:\w+ ){0,2}(?:articles?|reports?|news|emails?|videos?|ads?|links?|surveys?)\b/u
  @annual ~r/\b(?:per year|a year|annually|annual salary)\b/u

  @reply ~r/\breply (?:with )?["'“]?yes\b/u
  @opt_out ~r{\b(?:reply (?:with )?["'“]?(?:stop|unsubscribe)\b|unsubscribe(?: here| at)?[: ]+(?:https?://|www\.))}u
  @leads ~r/\b(?:more|extra|new) (?:phone )?(?:leads|calls|visits|customers)\b/u
  @bulk_offer ~r/\b(?:send|post|submit|promote) your (?:ads?|offer|message|company|business)\b.{0,80}\b(?:contact forms|(?:\d{1,3},\d{3}|\d{4,}|thousands of|millions of) (?:businesses|companies|recipients))\b/u
  @trial ~r/\b(?:free (?:\d+[- ]day )?(?:trial|test)|\d+ days? free)\b/u
  @trial_cta ~r/\b(?:(?:claim|start|get) (?:a|your) free trial|sign up (?:at|here|now|today|for))\b/u
  @seller ~r/\b(?:we (?:can )?(?:help|provide|offer|generate|turn|deliver)|our (?:service|(?:marketing )?platform|software))\b/u

  @login_instructions ~r/
    (?:^|[.!?:,;)]\s|\s(?:then|and|s?ftps?)\s)
    (?:enter|provide|type)\s(?:(?:your|the)\s)?
    (?:(?:host(?:name)?|server|login|username)\b[^.!?]{0,60})?
    \bpassword\b
  /ux
  @archive ~r{(?:https?://|www\.)[^\s<>]+\.(?:zip|rar|7z|exe)\b}u
  @supplied_password ~r/\b(?:the |archive |file |zip )password(?: is |: )\S+/u

  # A subject can restate the body. Keep one reason per kind of evidence,
  # with the most specific explanation first in each group.
  @pitch_reasons ~w(unrealistic_earnings unsolicited_outreach commercial_solicitation)
  @credential_reasons ~w(suspicious_download credential_request)

  def reasons(fields) do
    matches = Enum.flat_map(fields, &field_reasons/1)

    for group <- [@pitch_reasons, @credential_reasons],
        reason = Enum.find(group, &(&1 in matches)),
        do: reason
  end

  defp field_reasons(text) do
    # Reported UI prompts and quoted ads are not instructions from the sender.
    text = Regex.replace(@reported_quote, text, " ")
    text = Regex.replace(@reported_prompt, text, " ")
    linked? = String.contains?(text, ["http://", "https://", "www."])
    # A pricing question can repeat an offer. Keep checking the rest of the
    # message, and never exempt a request for credentials just for asking it.
    sales_text = Regex.replace(@buyer_question, text, " ")
    [pitch(sales_text, linked?), credential_risk(text, linked?)]
  end

  defp pitch(text, linked?) do
    cond do
      earnings?(text) ->
        "unrealistic_earnings"

      outreach?(text, linked?) ->
        "unsolicited_outreach"

      Enum.any?([@commercial, @buy, @seo_offer, @search_placement], &(text =~ &1)) ->
        "commercial_solicitation"

      true ->
        nil
    end
  end

  defp earnings?(text) do
    # Keep the task near the offer. A salary statement elsewhere in the
    # message must not turn a request to read an article into a pitch.
    text =~ @large_payout and
      text
      |> String.split(~r/[.!?] (?!just |simply )/u)
      |> Enum.any?(&(&1 =~ @large_payout and &1 =~ @easy_task and not (&1 =~ @annual)))
  end

  defp outreach?(text, linked?) do
    bulk_pitch?(text, linked?) or lead_pitch?(text) or trial_pitch?(text, linked?)
  end

  defp bulk_pitch?(text, linked?) do
    text =~ @bulk_offer and (linked? or text =~ ~r/\breply\b/u)
  end

  defp lead_pitch?(text) do
    text =~ @reply and Enum.count([@leads, @trial, @opt_out, @seller], &(text =~ &1)) >= 2
  end

  defp trial_pitch?(text, linked?) do
    signup? = text =~ @trial_cta

    text =~ @trial and
      (trial_invitation?(text, signup?) or
         (linked? and text =~ @seller and (signup? or text =~ @leads)))
  end

  defp trial_invitation?(text, signup?) do
    demo? = String.contains?(text, ["try our demo", "watch our demo"])
    invite? = signup? or demo? or String.contains?(text, "see it in action")
    (signup? and demo?) or (invite? and text =~ @opt_out)
  end

  defp credential_risk(text, linked?) do
    cond do
      linked? and text =~ ~r/\b(?:download|install)\b/u and
          (text =~ @login_instructions or (text =~ @archive and text =~ @supplied_password)) ->
        "suspicious_download"

      text =~ @credentials ->
        "credential_request"

      true ->
        nil
    end
  end
end
