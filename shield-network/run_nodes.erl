%% Copyright (C) 2026 Jhamal Symister
%% Licensed under the GNU General Public License v2.0.
-module(run_nodes).
-export([main/0]).
main() ->
    io:format("=== Shield Network: Erlang nodes ===~n~n"),
    Nodes = [hologram_satellite, fraud_shield, quantum_shield],
    {ok, _} = shield_sup:start_link(),
    Vox = <<"VOX ", 150:32/little, "payload">>,
    %% every node connects to every other node
    [io:format("  ~p -> ~p: ~p~n", [A, B, shield_nodes:connect(B, Vox, A)])
     || A <- Nodes, B <- Nodes, A /= B],
    %% bad coding tries to connect and is filtered
    io:format("  bad_coding -> fraud_shield: ~p~n",
              [shield_nodes:connect(fraud_shield, <<"NOPEjunk">>, bad_coding)]),
    %% fault tolerance
    Pid = whereis(quantum_shield),
    exit(Pid, kill),
    timer:sleep(50),
    io:format("~nKilled quantum_shield; supervisor restarted it: ~p~n",
              [whereis(quantum_shield) /= Pid]),
    [io:format("  ~p status: ~p~n", [N, shield_nodes:status(N)]) || N <- Nodes],
    halt().
