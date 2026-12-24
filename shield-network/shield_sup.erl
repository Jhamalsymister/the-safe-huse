%% Copyright (C) 2026 Jhamal Symister
%% Licensed under the GNU General Public License v2.0.
-module(shield_sup).
-behaviour(supervisor).
-export([start_link/0, init/1]).
start_link() -> supervisor:start_link({local, shield_sup}, ?MODULE, []).
init([]) ->
    Children = [#{id => N, start => {shield_nodes, start_link, [N]}}
                || N <- [hologram_satellite, fraud_shield, quantum_shield]],
    {ok, {{one_for_one, 5, 10}, Children}}.
