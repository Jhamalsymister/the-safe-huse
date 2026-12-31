# Copyright (C) 2026 Jhamal Symister. GPL-2.0, dual licensed.
defmodule EarningsAgent do
  @moduledoc """
  Earnings + bank-payment honesty tracker.
  REAL = verified bank record, REPORTED = user claim, UNVERIFIED = no proof.
  Never moves money, never stores bank credentials. Amounts in cents (integer).
  """
  defstruct entries: []

  def add(%__MODULE__{} = s, %{id: id, amount_cents: amt, source: src, proof: proof})
      when is_integer(amt) and amt != 0 do
    stamp = case proof do :bank_record -> :real; :receipt -> :reported; _ -> :unverified end
    entry = %{id: id, amount_cents: amt, source: src, stamp: stamp, hash: hash(id, amt, src, stamp)}
    %{s | entries: [entry | s.entries]}
  end

  def totals(%__MODULE__{entries: es}) do
    %{
      real_cents: sum(es, :real),
      reported_cents: sum(es, :reported),
      unverified_cents: sum(es, :unverified),
      count: length(es)
    }
  end

  def verify_chain(%__MODULE__{entries: es}) do
    Enum.all?(es, fn e -> e.hash == hash(e.id, e.amount_cents, e.source, e.stamp) end)
  end

  defp sum(es, stamp), do: es |> Enum.filter(&(&1.stamp == stamp)) |> Enum.map(& &1.amount_cents) |> Enum.sum()
  defp hash(id, amt, src, stamp), do: :crypto.hash(:sha256, "#{id}|#{amt}|#{src}|#{stamp}") |> Base.encode16(case: :lower)
end

# Self-test
s = struct(EarningsAgent)
|> EarningsAgent.add(%{id: "pay-1", amount_cents: 349_957, source: "bank transfer", proof: :bank_record})
|> EarningsAgent.add(%{id: "sale-1", amount_cents: 2_000, source: "gumroad claim", proof: :none})
t = EarningsAgent.totals(s)
true = t.real_cents == 349_957
true = t.unverified_cents == 2_000
true = EarningsAgent.verify_chain(s)
IO.inspect(t, label: "totals")
IO.puts("SELFTEST PASS 3/3")
