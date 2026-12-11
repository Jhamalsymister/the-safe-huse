-module(vox_sup).
-behaviour(supervisor).
-export([start_link/0, init/1]).
start_link() -> supervisor:start_link({local, vox_sup}, ?MODULE, []).
init([]) ->
    Children = [#{id => N, start => {vox_link, start_link, [N]}}
                || N <- [link_a, link_b, link_c]],
    {ok, {{one_for_one, 5, 10}, Children}}.
