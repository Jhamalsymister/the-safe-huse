# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# fix_security.ex — Elixir security companion for Fix-CapitalRift.ps1
# Drawn by Jhamal Symister, Ajax
# Pure Elixir stdlib, no dependencies. GPL-2.0-or-later.
#
# What it does (defensive, local files only — no network, no execution):
#   1. SHA-256 hashing of a file (streamed, constant memory)
#   2. Verify a download URL is on the official Microsoft domain allowlist
#   3. Check a PE (.exe) file for MZ/PE headers and an Authenticode
#      certificate-table entry (signature marker presence only — this does
#      NOT validate the signature chain; PowerShell Get-AuthenticodeSignature
#      in Fix-CapitalRift.ps1 remains the authority)
#   4. Scan a PowerShell script for dangerous patterns
#
# Usage:
#   elixir fix_security.ex hash <file>
#   elixir fix_security.ex url <https://...>
#   elixir fix_security.ex pe <file.exe>
#   elixir fix_security.ex scan <script.ps1>
#   elixir fix_security.ex selftest
#
# Exit code 0 = pass/allowed, 1 = fail/blocked, 2 = usage error.

defmodule FixSecurity do
  @moduledoc """
  Local, read-only security checks for the CapitalRift side-by-side fix.
  Never downloads, never executes the files it inspects.
  """

  # Official Microsoft download domains only. Exact host or a subdomain of
  # one of these. Anything else (lookalikes included) is blocked.
  @allowed_hosts ~w(
    aka.ms
    microsoft.com
    download.microsoft.com
    learn.microsoft.com
    go.microsoft.com
    www.microsoft.com
  )

  # PowerShell patterns that should never appear in this fix script.
  # {regex, label}
  @dangerous [
    {~r/Invoke-Expression|\biex\b/i, "Invoke-Expression / iex (arbitrary code execution)"},
    {~r/DownloadString|DownloadFile|DownloadData/i, ".NET WebClient download-and-run pattern"},
    {~r/-EncodedCommand|-enc\b/i, "Encoded command (obfuscation)"},
    {~r/FromBase64String/i, "Base64 decode (possible obfuscated payload)"},
    {~r/Set-MpPreference.*Disable|Add-MpPreference.*Exclusion/i, "Disabling/excluding Windows Defender"},
    {~r/Set-ExecutionPolicy\s+(Unrestricted|Bypass)\s+-Scope\s+(LocalMachine|CurrentUser)/i,
     "Permanently weakening execution policy (Process scope is fine)"},
    {~r/Start-Process[^\n]*-WindowStyle\s+Hidden/i, "Hidden process launch"},
    {~r/Net\.WebClient|Invoke-WebRequest[^\n]*\|\s*(iex|Invoke-Expression)/i,
     "Download piped into execution"},
    {~r/Remove-Item[^\n]*(-Recurse|-Force)[^\n]*(C:\\Windows|System32)/i,
     "Recursive/forced delete under Windows system paths"},
    {~r/reg\s+(add|delete)[^\n]*\\Run\b/i, "Registry Run-key persistence"},
    {~r/schtasks\s+\/create/i, "Scheduled-task persistence"},
    {~r/certutil[^\n]*-decode/i, "certutil decode (payload staging)"},
    {~r/bitsadmin\s+\/transfer/i, "BITS transfer download"},
    {~r/http:\/\//i, "Plain http:// URL (downloads must be https)"}
  ]

  # ---------- 1. SHA-256 ----------

  @doc "Streamed SHA-256 of a file, lowercase hex. {:ok, hex} | {:error, reason}"
  def sha256_file(path) do
    if File.regular?(path) do
      hash =
        path
        |> File.stream!([], 65_536)
        |> Enum.reduce(:crypto.hash_init(:sha256), &:crypto.hash_update(&2, &1))
        |> :crypto.hash_final()
        |> Base.encode16(case: :lower)

      {:ok, hash}
    else
      {:error, :not_a_regular_file}
    end
  rescue
    e in File.Error -> {:error, e.reason}
  end

  @doc "SHA-256 of an in-memory binary, lowercase hex."
  def sha256(data) when is_binary(data) do
    :crypto.hash(:sha256, data) |> Base.encode16(case: :lower)
  end

  # ---------- 2. Microsoft domain allowlist ----------

  @doc """
  :ok only for https URLs whose host is an official Microsoft domain
  (exact or subdomain). Blocks lookalikes like aka.ms.evil.com,
  evilaka.ms, userinfo tricks, and plain http.
  """
  def check_url(url) when is_binary(url) do
    uri = URI.parse(url)

    cond do
      uri.scheme != "https" -> {:error, "not https"}
      is_nil(uri.host) or uri.host == "" -> {:error, "no host"}
      not is_nil(uri.userinfo) -> {:error, "userinfo in URL (spoofing trick)"}
      allowed_host?(String.downcase(uri.host)) -> :ok
      true -> {:error, "host not on Microsoft allowlist: #{uri.host}"}
    end
  end

  defp allowed_host?(host) do
    Enum.any?(@allowed_hosts, fn allowed ->
      host == allowed or String.ends_with?(host, "." <> allowed)
    end)
  end

  def allowed_hosts, do: @allowed_hosts

  # ---------- 3. PE + signature marker ----------

  @doc """
  Inspect a PE file header without executing it.
  Returns {:ok, %{pe: true, signed_marker: boolean, machine: hex}} or
  {:error, reason}. signed_marker means the PE certificate table
  (data directory entry 4) is non-empty — an Authenticode signature is
  present. It does NOT prove the signature is valid or Microsoft's;
  verify that with Get-AuthenticodeSignature before installing.
  """
  def check_pe(path) do
    with {:ok, data} <- File.read(path),
         :ok <- require_mz(data),
         {:ok, pe_offset} <- pe_offset(data),
         :ok <- require_pe_signature(data, pe_offset),
         {:ok, machine, cert_size} <- pe_fields(data, pe_offset) do
      {:ok,
       %{
         pe: true,
         signed_marker: cert_size > 0,
         certificate_table_bytes: cert_size,
         machine: machine
       }}
    end
  end

  defp require_mz(<<"MZ", _::binary>>), do: :ok
  defp require_mz(_), do: {:error, "missing MZ header (not a Windows executable)"}

  # e_lfanew: uint32 LE at offset 0x3C
  defp pe_offset(data) when byte_size(data) >= 0x40 do
    <<_::binary-size(0x3C), offset::little-unsigned-32, _::binary>> = data
    if offset > 0 and offset + 24 <= byte_size(data),
      do: {:ok, offset},
      else: {:error, "PE header offset out of range"}
  end

  defp pe_offset(_), do: {:error, "file too small for a PE header"}

  defp require_pe_signature(data, offset) do
    case binary_part(data, offset, 4) do
      "PE\0\0" -> :ok
      _ -> {:error, "missing PE signature"}
    end
  end

  # COFF header after signature: Machine u16, then 18 more bytes;
  # optional header follows. Magic 0x10B = PE32 (data dirs at +96),
  # 0x20B = PE32+ (data dirs at +112). Certificate table = directory 4:
  # {virtual_address u32, size u32} at dirs + 4*8.
  defp pe_fields(data, offset) do
    coff = offset + 4
    <<_::binary-size(coff), machine::little-unsigned-16, _::binary>> = data
    opt = coff + 20

    if opt + 2 > byte_size(data) do
      {:error, "truncated optional header"}
    else
      <<_::binary-size(opt), magic::little-unsigned-16, _::binary>> = data

      dirs_offset =
        case magic do
          0x10B -> opt + 96
          0x20B -> opt + 112
          _ -> nil
        end

      cond do
        is_nil(dirs_offset) ->
          {:error, "unknown optional-header magic 0x#{Integer.to_string(magic, 16)}"}

        dirs_offset + 40 > byte_size(data) ->
          {:error, "truncated data directories"}

        true ->
          cert_entry = dirs_offset + 4 * 8
          <<_::binary-size(cert_entry), _addr::little-unsigned-32,
            cert_size::little-unsigned-32, _::binary>> = data

          {:ok, "0x" <> Integer.to_string(machine, 16), cert_size}
      end
    end
  end

  # ---------- 4. PowerShell dangerous-pattern scan ----------

  @doc """
  Scan script text. Returns list of {line_number, label, line} findings.
  Comment-only lines are skipped so documentation can name the patterns.
  """
  def scan_powershell(text) when is_binary(text) do
    text
    |> String.split(~r/\r?\n/)
    |> Enum.with_index(1)
    |> Enum.reject(fn {line, _} -> String.trim(line) |> String.starts_with?("#") end)
    |> Enum.flat_map(fn {line, n} ->
      for {regex, label} <- @dangerous, Regex.match?(regex, line) do
        {n, label, String.trim(line)}
      end
    end)
  end

  def scan_file(path) do
    case File.read(path) do
      {:ok, text} -> {:ok, scan_powershell(text)}
      {:error, reason} -> {:error, reason}
    end
  end

  # ---------- Selftest ----------

  def selftest do
    checks = [
      {"sha256 known vector (\"abc\")",
       sha256("abc") ==
         "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"},
      {"allow aka.ms redistributable",
       check_url("https://aka.ms/vs/17/release/vc_redist.x64.exe") == :ok},
      {"allow download.microsoft.com",
       check_url("https://download.microsoft.com/download/x/vcredist_x64.exe") == :ok},
      {"block lookalike aka.ms.evil.com",
       match?({:error, _}, check_url("https://aka.ms.evil.com/vc_redist.x64.exe"))},
      {"block evilaka.ms", match?({:error, _}, check_url("https://evilaka.ms/x.exe"))},
      {"block plain http", match?({:error, _}, check_url("http://aka.ms/vc_redist.x64.exe"))},
      {"block userinfo spoof",
       match?({:error, _}, check_url("https://aka.ms@evil.com/x.exe"))},
      {"scan flags iex + DownloadString",
       length(scan_powershell("iex (New-Object Net.WebClient).DownloadString('x')")) >= 2},
      {"scan flags encoded command",
       scan_powershell("powershell -EncodedCommand aGVsbG8=") != []},
      {"scan clean on safe line",
       scan_powershell("Invoke-WebRequest -Uri 'https://aka.ms/x.exe' -OutFile $file") == []},
      {"scan skips comment lines",
       scan_powershell("# never use iex or DownloadString here") == []},
      {"pe check rejects non-PE", match?({:error, _}, check_pe(__ENV__.file))},
      {"pe check accepts synthetic signed PE32+", synthetic_pe_check()},
      {"sha256_file matches sha256 of contents", file_hash_check()}
    ]

    Enum.each(checks, fn {name, ok} ->
      IO.puts("#{if ok, do: "PASS", else: "FAIL"}  #{name}")
    end)

    passed = Enum.count(checks, &elem(&1, 1))
    IO.puts("selftest: #{passed}/#{length(checks)} PASS")
    if passed == length(checks), do: :ok, else: :error
  end

  # Build a minimal synthetic PE32+ in a temp file: MZ, e_lfanew=0x80,
  # PE signature, COFF (machine 0x8664), optional header magic 0x20B,
  # certificate-table directory size 16 -> signed_marker must be true.
  defp synthetic_pe_check do
    pe_offset = 0x80
    opt = pe_offset + 4 + 20
    cert_entry = opt + 112 + 4 * 8
    size = cert_entry + 8 + 16

    data =
      :binary.copy(<<0>>, size)
      |> put_bytes(0, "MZ")
      |> put_bytes(0x3C, <<pe_offset::little-unsigned-32>>)
      |> put_bytes(pe_offset, "PE\0\0")
      |> put_bytes(pe_offset + 4, <<0x8664::little-unsigned-16>>)
      |> put_bytes(opt, <<0x20B::little-unsigned-16>>)
      |> put_bytes(cert_entry, <<0::little-unsigned-32, 16::little-unsigned-32>>)

    path = Path.join(System.tmp_dir!(), "fix_security_synthetic_pe.exe")
    File.write!(path, data)
    result = check_pe(path)
    File.rm(path)
    match?({:ok, %{pe: true, signed_marker: true, machine: "0x8664"}}, result)
  end

  defp put_bytes(data, offset, bytes) do
    head = binary_part(data, 0, offset)
    tail_start = offset + byte_size(bytes)
    tail = binary_part(data, tail_start, byte_size(data) - tail_start)
    head <> bytes <> tail
  end

  defp file_hash_check do
    path = Path.join(System.tmp_dir!(), "fix_security_hash_test.txt")
    File.write!(path, "abc")
    result = sha256_file(path)
    File.rm(path)
    result == {:ok, sha256("abc")}
  end

  # ---------- CLI ----------

  def main(argv) do
    case argv do
      ["hash", path] ->
        case sha256_file(path) do
          {:ok, hex} -> IO.puts("#{hex}  #{path}")
          {:error, r} -> fail("cannot hash #{path}: #{inspect(r)}")
        end

      ["url", url] ->
        case check_url(url) do
          :ok -> IO.puts("ALLOWED (official Microsoft domain): #{url}")
          {:error, r} -> fail("BLOCKED: #{r}")
        end

      ["pe", path] ->
        case check_pe(path) do
          {:ok, info} ->
            IO.puts("PE executable, machine #{info.machine}")

            if info.signed_marker do
              IO.puts(
                "Authenticode certificate table present (#{info.certificate_table_bytes} bytes) — signature marker OK."
              )

              IO.puts("Still verify signer with Get-AuthenticodeSignature before installing.")
            else
              fail("No Authenticode certificate table — unsigned, do not install.")
            end

          {:error, r} ->
            fail("PE check failed: #{r}")
        end

      ["scan", path] ->
        case scan_file(path) do
          {:ok, []} ->
            IO.puts("CLEAN: no dangerous patterns in #{path}")

          {:ok, findings} ->
            Enum.each(findings, fn {n, label, line} ->
              IO.puts("line #{n}: #{label}\n  #{line}")
            end)

            fail("#{length(findings)} dangerous pattern(s) found")

          {:error, r} ->
            fail("cannot scan #{path}: #{inspect(r)}")
        end

      ["selftest"] ->
        if selftest() != :ok, do: System.halt(1)

      _ ->
        IO.puts("""
        fix_security.ex — Elixir security companion (Drawn by Jhamal Symister, Ajax)
          elixir fix_security.ex hash <file>     SHA-256 of a file
          elixir fix_security.ex url <url>       Microsoft-domain allowlist check
          elixir fix_security.ex pe <file.exe>   PE header + signature-marker check
          elixir fix_security.ex scan <file.ps1> Dangerous PowerShell pattern scan
          elixir fix_security.ex selftest        Run built-in tests
        """)

        System.halt(2)
    end
  end

  defp fail(message) do
    IO.puts(:stderr, message)
    System.halt(1)
  end
end

# Run as a script when invoked with arguments:
#   elixir fix_security.ex selftest
# Requiring the file with no CLI args just defines the module.
if System.argv() != [] do
  FixSecurity.main(System.argv())
end
