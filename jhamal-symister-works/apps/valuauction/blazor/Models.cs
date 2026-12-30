// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

namespace ValuAuction;

public class Comparable
{
    public double? Price { get; set; }
    public double? Weight { get; set; }
    public double? Condition { get; set; }
    public double? Rarity { get; set; }
    public double? Age { get; set; }

    public double PriceValue => Price ?? 0;
    public double WeightValue => Weight ?? 1;
    public double ConditionValue => Condition ?? 1;
    public double RarityValue => Rarity ?? 1;
    public double AgeValue => Age ?? 0;
}

public class Bid
{
    public double Amount { get; set; }
    public long T { get; set; }
}

public class Auction
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Cat { get; set; } = "";
    public string Formula { get; set; } = "";
    public List<Comparable> Comps { get; set; } = new();
    public List<Bid> Bids { get; set; } = new();
    public long Created { get; set; }
}