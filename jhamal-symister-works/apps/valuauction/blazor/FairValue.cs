// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

namespace ValuAuction;

public static class FairValue
{
    public static (double? Value, string? Error) Compute(Auction a)
    {
        var comps = a.Comps;
        if (comps.Count == 0) return (null, "No comparables");

        var scope = new Dictionary<string, object>
        {
            ["price"] = comps.Select(c => c.PriceValue).ToArray(),
            ["weight"] = comps.Select(c => c.WeightValue).ToArray(),
            ["condition"] = comps.Select(c => c.ConditionValue).ToArray(),
            ["rarity"] = comps.Select(c => c.RarityValue).ToArray(),
            ["age"] = comps.Select(c => c.AgeValue).ToArray(),
        };

        try
        {
            string f = string.IsNullOrWhiteSpace(a.Formula)
                ? "weighted_avg(price * condition * rarity, weight)"
                : a.Formula;

            object raw = ValueML.Run(f, scope);

            // If the formula produced a vector, reduce it to a single fair value by weight.
            if (raw is double[] arr)
            {
                if (arr.Length != comps.Count) return (null, "Result vector length mismatch");
                raw = ValueML.WeightedAvg(arr, (double[])scope["weight"]);
            }

            double val = (double)raw;
            if (double.IsNaN(val) || double.IsInfinity(val)) return (null, "Formula returned non-finite");
            return (val, null);
        }
        catch (Exception e)
        {
            return (null, e.Message);
        }
    }
}