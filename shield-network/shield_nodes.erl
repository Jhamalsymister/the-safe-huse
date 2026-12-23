%% Copyright (C) 2026 Jhamal Symister
%% Licensed under the GNU General Public License v2.0.
%% Shield Network — Erlang node coordinator.
%% Three shield nodes (hologram satellite, fraud shield, quantum
%% shield) as supervised gen_servers. Each node only accepts payloads
%% that pass the connection filter (magic + size sanity here; the
%% strict .vox validation lives in shield_network.py). Bad coding is
%% rejected at the boundary; a crashed node restarts without dropping
%% the network. By Jhamal Symister.
-module(shield_nodes).
-behaviour(gen_server).
-export([start_link/1, connect/3, status/1]).
-export([init/1, handle_call/3, handle_cast/2]).

start_link(Name) -> gen_server:start_link({local, Name}, ?MODULE, Name, []).
connect(Node, Payload, From) -> gen_server:call(Node, {connect, Payload, From}).
status(Node) -> gen_server:call(Node, status).

init(Name) -> {ok, #{node => Name, accepted => 0, rejected => 0, peers => []}}.

%% Connection filter: only well-formed VOX payloads may connect.
filter(<<"VOX ", _Version:32/little, _Rest/binary>>) -> ok;
filter(_) -> {reject, bad_magic}.

handle_call(status, _From, S) -> {reply, S, S};
handle_call({connect, Payload, From}, _From, S) ->
    case filter(Payload) of
        ok ->
            Peers = lists:usort([From | maps:get(peers, S)]),
            {reply, {accepted, byte_size(Payload)},
             S#{accepted := maps:get(accepted, S) + 1, peers := Peers}};
        {reject, Reason} ->
            {reply, {rejected, Reason},
             S#{rejected := maps:get(rejected, S) + 1}}
    end.

handle_cast(_Msg, S) -> {noreply, S}.
