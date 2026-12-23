%% Copyright (C) 2026 Jhamal Symister
%% Licensed under the GNU General Public License v2.0.
%% VOX Link — Erlang connection manager.
%% Erlang does what Erlang is strong at: many concurrent, supervised
%% Bluetooth links, each streaming .vox blueprint chunks, fault-tolerant.
%% Simulated radios (no Bluetooth hardware here): each link process
%% chunks a .vox payload at MTU-3 bytes and accounts transfer time at
%% its PHY rate. A crashed link restarts under the supervisor without
%% dropping the others — the safe way to run many connections.
%% By Jhamal Symister.
-module(vox_link).
-behaviour(gen_server).
-export([start_link/1, transfer/3, status/1]).
-export([init/1, handle_call/3, handle_cast/2]).

start_link(Name) -> gen_server:start_link({local, Name}, ?MODULE, [], []).
transfer(Name, Bytes, PhyBps) -> gen_server:call(Name, {transfer, Bytes, PhyBps}).
status(Name) -> gen_server:call(Name, status).

init([]) -> {ok, #{transfers => 0, bytes => 0}}.

handle_call(status, _From, S) -> {reply, S, S};
handle_call({transfer, Bytes, PhyBps}, _From, S) ->
    Payload = 244,                       %% MTU 247 - 3 byte ATT header
    Chunks = ceil(Bytes / Payload),
    Efficiency = 0.65,
    Seconds = Bytes * 8 / (PhyBps * Efficiency),
    Result = #{bytes => Bytes, chunks => Chunks,
               seconds => round(Seconds * 100) / 100},
    {reply, Result,
     S#{transfers := maps:get(transfers, S) + 1,
        bytes := maps:get(bytes, S) + Bytes}}.

handle_cast(_Msg, S) -> {noreply, S}.
