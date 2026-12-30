// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

using Microsoft.JSInterop;

namespace ValuAuction;

/// <summary>Thin wrapper over the browser's localStorage via the vaStorage JS helper.</summary>
public class LocalStorage
{
    private readonly IJSRuntime _js;
    public LocalStorage(IJSRuntime js) => _js = js;

    public async Task<string?> GetItem(string key)
        => await _js.InvokeAsync<string?>("vaStorage.get", key);

    public async Task SetItem(string key, string value)
        => await _js.InvokeVoidAsync("vaStorage.set", key, value);
}