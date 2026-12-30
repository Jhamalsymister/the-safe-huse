%% Copyright (C) 2026 Jhamal Symister
%% Licensed under the GNU General Public License v2.0.

%% voxel_core.erl — Erlang core voxel module (companion to voxel_generator.ex)
%% Drawn by Jhamal Symister, Ajax · GPL-2.0-or-later
%% Compile: erlc voxel_core.erl
%% Test:    erl -noshell -s voxel_core test -s init stop
-module(voxel_core).
-export([quantum_atom/0, volcano_cone/0, count/1, bounds/1, test/0]).

%% Voxel = {X, Y, Z, {R, G, B}}

quantum_atom() ->
    Gold = {212, 175, 55}, Bright = {255, 215, 90},
    Nucleus = [{X, Y, Z, Bright} || X <- lists:seq(-1, 1),
                                    Y <- lists:seq(-1, 1),
                                    Z <- lists:seq(-1, 1)],
    Ring = fun(Rot) ->
        [begin
             T = A / 48 * 2 * math:pi(),
             X = round(9 * math:cos(T)), Y = round(9 * math:sin(T)),
             case Rot of
                 xy -> {X, Y, 0, Gold};
                 xz -> {X, 0, Y, Gold};
                 yz -> {0, X, Y, Gold}
             end
         end || A <- lists:seq(0, 47)]
    end,
    lists:usort(Nucleus ++ Ring(xy) ++ Ring(xz) ++ Ring(yz)).

volcano_cone() ->
    Dark = {70, 55, 20}, Ash = {120, 115, 110}, Lava = {255, 110, 40},
    Cone = [{X, Y, Z, case Y > 8 of true -> Ash; false -> Dark end}
            || Y <- lists:seq(0, 10),
               R <- [round(11 - Y * 0.9)],
               X <- lists:seq(-R, R), Z <- lists:seq(-R, R),
               math:sqrt(X * X + Z * Z) =< R,
               math:sqrt(X * X + Z * Z) >= R - 1.6],
    Cap = [{X, 11, Z, Lava} || X <- lists:seq(-2, 2), Z <- lists:seq(-2, 2),
                                X * X + Z * Z =< 5],
    lists:usort(Cone ++ Cap).

count(Voxels) -> length(Voxels).

bounds(Voxels) ->
    Xs = [X || {X, _, _, _} <- Voxels],
    Ys = [Y || {_, Y, _, _} <- Voxels],
    Zs = [Z || {_, _, Z, _} <- Voxels],
    {{lists:min(Xs), lists:max(Xs)},
     {lists:min(Ys), lists:max(Ys)},
     {lists:min(Zs), lists:max(Zs)}}.

test() ->
    Atom = quantum_atom(),
    Volcano = volcano_cone(),
    io:format("quantum_atom voxels: ~p bounds: ~p~n", [count(Atom), bounds(Atom)]),
    io:format("volcano_cone voxels: ~p bounds: ~p~n", [count(Volcano), bounds(Volcano)]),
    true = count(Atom) > 50,
    true = count(Volcano) > 100,
    io:format("ERLANG VOXEL TEST PASS~n"),
    ok.
