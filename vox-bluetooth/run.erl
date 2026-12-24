%% Copyright (C) 2026 Jhamal Symister
%% Licensed under the GNU General Public License v2.0.
%% Demo runner: supervisor + 3 concurrent BLE links.
-module(run).
-export([main/0]).
main() ->
    io:format("=== VOX Link: Erlang concurrent BLE link manager ===~n~n"),
    {ok, _Sup} = vox_sup:start_link(),
    Jobs = [{link_a, 1884, 2000000, "hologram .vox over 2M PHY"},
            {link_b, 78164, 2000000, "fraud shield .vox over 2M PHY"},
            {link_c, 792288, 125000, "quantum shield .vox over Coded S=8"}],
    Parent = self(),
    [spawn(fun() ->
               R = vox_link:transfer(N, B, P),
               Parent ! {done, Label, R}
           end) || {N, B, P, Label} <- Jobs],
    [receive {done, Label, R} ->
         io:format("  ~s: ~p bytes, ~p chunks, ~p s~n",
                   [Label, maps:get(bytes, R), maps:get(chunks, R),
                    maps:get(seconds, R)])
     end || _ <- Jobs],
    %% fault tolerance: kill a link, supervisor restarts it
    Pid = whereis(link_b),
    exit(Pid, kill),
    timer:sleep(50),
    Restarted = whereis(link_b) /= Pid,
    io:format("~nKilled link_b; supervisor restarted it: ~p~n", [Restarted]),
    io:format("link_a status: ~p~n", [vox_link:status(link_a)]),
    halt().
