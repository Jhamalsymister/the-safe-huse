# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

%% quantum_wave.erl — quantum wave-packet math for the Quantum Wave Radio.
%% RESEARCH-level math: Gaussian wave packets, superposition, Born-rule
%% probability density, and measurement sampling. Receive-only project:
%% this module computes numbers; it never touches RF hardware.
-module(quantum_wave).

-export([wave_packet/3, probability_density/3, superposition/3,
         measure/4, expected_frequency/3, bandwidth_uncertainty/1]).

%% Gaussian wave packet amplitude at frequency offset X (kHz) from center,
%% packet width Sigma (kHz), carrier phase PhaseDeg.
%% psi(x) = exp(-x^2 / (4 sigma^2)) * exp(i * phase)  (complex as {Re, Im})
wave_packet(X, Sigma, PhaseDeg) when Sigma > 0 ->
    Envelope = math:exp(-(X * X) / (4.0 * Sigma * Sigma)),
    Phase = PhaseDeg * math:pi() / 180.0,
    {Envelope * math:cos(Phase), Envelope * math:sin(Phase)}.

%% Born rule: probability density |psi(x)|^2, normalized Gaussian.
probability_density(X, Sigma, _PhaseDeg) when Sigma > 0 ->
    Norm = 1.0 / (Sigma * math:sqrt(2.0 * math:pi())),
    Norm * math:exp(-(X * X) / (2.0 * Sigma * Sigma)).

%% Superposition of N states: equal-amplitude sum of wave packets whose
%% centers are spaced one sigma apart, returned as probability density.
superposition(X, Sigma, States) when Sigma > 0, States >= 1 ->
    Offsets = [(I - (States - 1) / 2.0) * Sigma || I <- lists:seq(0, States - 1)],
    {Re, Im} = lists:foldl(
        fun(Off, {AR, AI}) ->
            {R, I} = wave_packet(X - Off, Sigma, 0.0),
            {AR + R, AI + I}
        end, {0.0, 0.0}, Offsets),
    (Re * Re + Im * Im) / States.

%% Measurement: draw Shots samples from the Born distribution (Box-Muller),
%% decohered by factor (1 - DecoherenceRate). Returns sorted samples (kHz offsets).
measure(Sigma, Shots, DecoherenceRate, Seed) when Sigma > 0, Shots > 0 ->
    _ = rand:seed(exsss, Seed),
    EffectiveSigma = Sigma / max(0.05, 1.0 - DecoherenceRate),
    Samples = [gaussian_sample() * EffectiveSigma || _ <- lists:seq(1, Shots)],
    lists:sort(Samples).

gaussian_sample() ->
    U1 = max(1.0e-12, rand:uniform()),
    U2 = rand:uniform(),
    math:sqrt(-2.0 * math:log(U1)) * math:cos(2.0 * math:pi() * U2).

%% Expected frequency offset <x> and spread for a packet: {Mean, StdDev}.
expected_frequency(_Center, Sigma, Samples) ->
    N = length(Samples),
    Mean = lists:sum(Samples) / N,
    Var = lists:foldl(fun(S, Acc) -> Acc + (S - Mean) * (S - Mean) end, 0.0, Samples) / N,
    {Mean, math:sqrt(Var), Sigma}.

%% Time-frequency uncertainty floor: delta_f * delta_t >= 1/(4 pi).
%% Returns minimum time resolution (microseconds) for a given bandwidth (kHz).
bandwidth_uncertainty(BandwidthKhz) when BandwidthKhz > 0 ->
    DeltaTSeconds = 1.0 / (4.0 * math:pi() * BandwidthKhz * 1000.0),
    DeltaTSeconds * 1.0e6.
