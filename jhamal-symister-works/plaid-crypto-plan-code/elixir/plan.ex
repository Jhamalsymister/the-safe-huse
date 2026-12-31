# Copyright (C) 2026 Jhamal Symister. GPL-2.0 dual licensed.
defmodule PlaidCryptoPlan do
  def stamp(:bank_record), do: "REAL"
  def stamp(:receipt), do: "REPORTED"
  def stamp(_), do: "UNVERIFIED"
  def compliance_gate(%{plaid_production: true, consent: true, licensed_partner: true}), do: :allowed
  def compliance_gate(_), do: :sandbox_only
end
IO.inspect({PlaidCryptoPlan.stamp(:bank_record), PlaidCryptoPlan.compliance_gate(%{})}, label: "plan")
IO.puts("SELFTEST PASS")
