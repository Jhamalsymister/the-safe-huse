// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

using System.Globalization;
using System.Text;

namespace ValuAuction;

/// <summary>
/// ValueML — a tiny, SAFE, VECTOR-based math expression language.
/// Pure C#, no eval, no reflection, no network. A formula can only compute numbers.
/// Scalars are <see cref="double"/>; vectors are <see cref="double"/>[].
/// </summary>
public static class ValueML
{
    private enum TokType { Num, Id, Op, Eof }
    private readonly record struct Token(TokType Type, string Text, double Num);

    private static bool IsVec(object o) => o is double[];

    private static double AsScalar(object o) => (double)o;

    // element-wise binary op with scalar broadcast
    private static object Binop(object a, object b, Func<double, double, double> fn)
    {
        if (a is double[] va && b is double[] vb)
        {
            if (va.Length != vb.Length) throw new Exception("vector length mismatch");
            var r = new double[va.Length];
            for (int i = 0; i < r.Length; i++) r[i] = fn(va[i], vb[i]);
            return r;
        }
        if (a is double[] va2)
        {
            double s = AsScalar(b);
            var r = new double[va2.Length];
            for (int i = 0; i < r.Length; i++) r[i] = fn(va2[i], s);
            return r;
        }
        if (b is double[] vb2)
        {
            double s = AsScalar(a);
            var r = new double[vb2.Length];
            for (int i = 0; i < r.Length; i++) r[i] = fn(s, vb2[i]);
            return r;
        }
        return fn(AsScalar(a), AsScalar(b));
    }

    private static object Unop(object a, Func<double, double> fn)
    {
        if (a is double[] va) { var r = new double[va.Length]; for (int i = 0; i < r.Length; i++) r[i] = fn(va[i]); return r; }
        return fn(AsScalar(a));
    }

    private static double Reduce(object a, Func<double, double, double> fn)
    {
        var arr = a is double[] va ? va : new[] { AsScalar(a) };
        if (arr.Length == 0) return double.NaN;
        double r = arr[0];
        for (int i = 1; i < arr.Length; i++) r = fn(r, arr[i]);
        return r;
    }

    private static double[] ToArr(object a) => a is double[] va ? va : new[] { AsScalar(a) };

    public static double WeightedAvg(object values, object weights)
    {
        var v = ToArr(values);
        var w = ToArr(weights);
        if (v.Length != w.Length) throw new Exception("weighted_avg: values and weights must be same length");
        double num = 0, den = 0;
        for (int i = 0; i < v.Length; i++) { num += v[i] * w[i]; den += w[i]; }
        if (den == 0) return 0;
        return num / den;
    }

    private static readonly Dictionary<string, Func<List<object>, object>> Funcs = new()
    {
        ["avg"] = args => { var a = ToArr(Arg(args)); return a.Average(); },
        ["sum"] = args => ToArr(Arg(args)).Sum(),
        ["min"] = args => Reduce(Arg(args), Math.Min),
        ["max"] = args => Reduce(Arg(args), Math.Max),
        ["median"] = args => { var s = ToArr(Arg(args)); Array.Sort(s); int m = s.Length / 2; return s.Length % 2 == 1 ? s[m] : (s[m - 1] + s[m]) / 2.0; },
        ["sqrt"] = args => Unop(Arg(args), Math.Sqrt),
        ["log"] = args => Unop(Arg(args), Math.Log),
        ["exp"] = args => Unop(Arg(args), Math.Exp),
        ["abs"] = args => Unop(Arg(args), Math.Abs),
        ["round"] = args => Unop(Arg(args), x => Math.Floor(x + 0.5)),
        ["floor"] = args => Unop(Arg(args), Math.Floor),
        ["ceil"] = args => Unop(Arg(args), Math.Ceiling),
        ["weighted_avg"] = args => WeightedAvg(args[0], args[1]),
        ["pow"] = args => Binop(args[0], args[1], Math.Pow),
    };

    private static object Arg(List<object> args)
    {
        if (args.Count == 1) return args[0];
        var list = new List<double>();
        foreach (var a in args)
        {
            if (a is double[] va) list.AddRange(va);
            else list.Add((double)a);
        }
        return list.ToArray();
    }

    private static List<Token> Tokenize(string src)
    {
        var t = new List<Token>();
        int i = 0;
        while (i < src.Length)
        {
            char c = src[i];
            if (char.IsWhiteSpace(c)) { i++; continue; }
            if (char.IsDigit(c) || c == '.')
            {
                int j = i;
                while (j < src.Length && (char.IsDigit(src[j]) || src[j] == '.')) j++;
                t.Add(new Token(TokType.Num, src[i..j], double.Parse(src[i..j], CultureInfo.InvariantCulture)));
                i = j; continue;
            }
            if (char.IsLetter(c) || c == '_')
            {
                int j = i;
                while (j < src.Length && (char.IsLetterOrDigit(src[j]) || src[j] == '_')) j++;
                t.Add(new Token(TokType.Id, src[i..j], 0));
                i = j; continue;
            }
            if (i + 1 < src.Length)
            {
                string two = src.Substring(i, 2);
                if (two is "<=" or ">=" or "==" or "!=") { t.Add(new Token(TokType.Op, two, 0)); i += 2; continue; }
            }
            if ("+-*/^%(),<>".IndexOf(c) >= 0) { t.Add(new Token(TokType.Op, c.ToString(), 0)); i++; continue; }
            throw new Exception("Unexpected character: " + c);
        }
        t.Add(new Token(TokType.Eof, "", 0));
        return t;
    }

    private class Parser
    {
        private readonly List<Token> _toks;
        private readonly Dictionary<string, object> _scope;
        private int _p;
        public Parser(List<Token> toks, Dictionary<string, object> scope) { _toks = toks; _scope = scope; }
        private Token Peek() => _toks[_p];
        private bool Eat(string v) { if (Peek().Text == v) { _p++; return true; } return false; }

        public object Parse()
        {
            var r = Comparison();
            if (Peek().Type != TokType.Eof) throw new Exception("Unexpected trailing input near: " + Peek().Text);
            return r;
        }

        private object Comparison()
        {
            object left = Additive();
            while (Peek().Text is "<" or "<=" or ">" or ">=" or "==" or "!=")
            {
                string op = _toks[_p++].Text;
                object right = Additive();
                left = Binop(left, right, (l, r) =>
                    op == "<" ? (l < r ? 1 : 0) : op == "<=" ? (l <= r ? 1 : 0) :
                    op == ">" ? (l > r ? 1 : 0) : op == ">=" ? (l >= r ? 1 : 0) :
                    op == "==" ? (l == r ? 1 : 0) : (l != r ? 1 : 0));
            }
            return left;
        }

        private object Additive()
        {
            object left = Multiplicative();
            while (Peek().Text is "+" or "-")
            {
                string op = _toks[_p++].Text;
                object right = Multiplicative();
                left = Binop(left, right, op == "+" ? (Func<double, double, double>)((a, b) => a + b) : (a, b) => a - b);
            }
            return left;
        }

        private object Multiplicative()
        {
            object left = Unary();
            while (Peek().Text is "*" or "/" or "%")
            {
                string op = _toks[_p++].Text;
                object right = Unary();
                left = op == "*" ? Binop(left, right, (a, b) => a * b)
                     : op == "/" ? Binop(left, right, (a, b) => a / b)
                     : Binop(left, right, (a, b) => a % b);
            }
            return left;
        }

        private object Unary()
        {
            if (Peek().Text == "-") { _p++; return Unop(Unary(), x => -x); }
            if (Peek().Text == "+") { _p++; return Unary(); }
            return Power();
        }

        private object Power()
        {
            object basev = Primary();
            if (Peek().Text == "^") { _p++; object exp = Unary(); return Binop(basev, exp, Math.Pow); }
            return basev;
        }

        private object Primary()
        {
            Token tok = Peek();
            if (tok.Type == TokType.Num) { _p++; return tok.Num; }
            if (tok.Text == "(")
            {
                _p++; object v = Comparison();
                if (!Eat(")")) throw new Exception("Expected )");
                return v;
            }
            if (tok.Type == TokType.Id)
            {
                _p++; string name = tok.Text;
                if (Peek().Text == "(")
                {
                    _p++;
                    var args = new List<object>();
                    if (Peek().Text != ")")
                    {
                        while (true)
                        {
                            args.Add(Comparison());
                            if (Peek().Text == ",") { _p++; continue; }
                            break;
                        }
                    }
                    if (!Eat(")")) throw new Exception("Expected ) after args");
                    if (!Funcs.TryGetValue(name, out var fn)) throw new Exception("Unknown function: " + name);
                    if (name is "weighted_avg" or "pow")
                    {
                        if (args.Count != 2) throw new Exception(name + " expects 2 arguments");
                        return fn(new List<object> { args[0], args[1] });
                    }
                    return fn(args);
                }
                return _scope.TryGetValue(name, out var v) ? v : double.NaN;
            }
            throw new Exception("Unexpected token: " + tok.Text);
        }
    }

    /// <summary>Parse and evaluate. Returns a double (scalar) or double[] (vector).</summary>
    public static object Run(string src, Dictionary<string, object> scope)
    {
        return new Parser(Tokenize(src), scope).Parse();
    }
}