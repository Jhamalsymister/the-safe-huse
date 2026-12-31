// Copyright (C) 2026 Jhamal Symister. GPL-2.0, dual licensed.
// Kotlin agent: sends only amount/source/proof-type to the Elixir tracker.
// Never collects bank credentials, never moves money.
enum class Proof { BANK_RECORD, RECEIPT, NONE }
data class Earning(val id: String, val amountCents: Long, val source: String, val proof: Proof) {
    val stamp: String get() = when (proof) {
        Proof.BANK_RECORD -> "REAL"; Proof.RECEIPT -> "REPORTED"; Proof.NONE -> "UNVERIFIED"
    }
}
class EarningsAgent {
    private val entries = mutableListOf<Earning>()
    fun add(e: Earning) { require(e.amountCents != 0L); entries += e }
    fun totals(): Map<String, Long> = entries.groupBy { it.stamp }
        .mapValues { (_, v) -> v.sumOf { it.amountCents } }
}
fun main() {
    val a = EarningsAgent()
    a.add(Earning("pay-1", 349957, "bank transfer", Proof.BANK_RECORD))
    println(a.totals())
}
