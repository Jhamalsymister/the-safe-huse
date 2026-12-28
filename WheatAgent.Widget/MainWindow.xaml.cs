using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.CompilerServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;

namespace WheatAgent.Widget;

public class ChatMessage : INotifyPropertyChanged
{
    public string Who { get; set; } = "";
    public string Text { get; set; } = "";
    public string Bg { get; set; } = "#1F2937";
    public string Border { get; set; } = "#374151";
    public HorizontalAlignment Align { get; set; } = HorizontalAlignment.Left;

    public event PropertyChangedEventHandler? PropertyChanged;
    protected void OnPropertyChanged([CallerMemberName] string? name = null) =>
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));
}

public partial class MainWindow : Window
{
    private readonly ObservableCollection<ChatMessage> _messages = new();
    private readonly string _workspaceRoot =
        @"C:\Users\PC\Downloads\hvac handbooks";

    public MainWindow()
    {
        InitializeComponent();
        MessageList.ItemsSource = _messages;
        AddMessage("system", "kilo ai · jhamal symister persona · wheat-agent-wsl widget ready.", "#111827", "#374151");
    }

    private void TitleBar_MouseDown(object sender, MouseButtonEventArgs e)
    {
        if (e.LeftButton == MouseButtonState.Pressed) DragMove();
    }

    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void Close_Click(object sender, RoutedEventArgs e) => Close();

    private void InputBox_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter) Send_Click(sender, null!);
    }

    private async void Send_Click(object sender, RoutedEventArgs e)
    {
        var text = InputBox.Text.Trim();
        if (string.IsNullOrEmpty(text)) return;

        AddMessage("you", text, "#1F2937", "#374151", HorizontalAlignment.Right);
        InputBox.Text = "";
        SetStatus("Invoking Elixir WSL Foundry agent...");

        await Task.Run(() => InvokeElixir(text));
    }

    private void InvokeElixir(string userMessage)
    {
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "wsl",
                Arguments = $"./wheat_agent_client \"{Escape(userMessage)}\"",
                WorkingDirectory = _workspaceRoot,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            psi.EnvironmentVariables["WHEAT_AGENT_ENDPOINT"] =
                "https://jhamalsymister-7663-resource.services.ai.azure.com/api/projects/jhamalsymister-7663";
            psi.EnvironmentVariables["WHEAT_AGENT_NAME"] = "wheat-agent-g5896ys3gd";
            psi.EnvironmentVariables["WHEAT_AGENT_MESSAGE"] = userMessage;

            using var process = Process.Start(psi);
            var output = process?.StandardOutput.ReadToEnd() ?? "";
            var error = process?.StandardError.ReadToEnd() ?? "";
            process?.WaitForExit();

            var reply = string.IsNullOrWhiteSpace(output)
                ? $"Elixir agent returned no output. {error.Trim()}"
                : output.Trim();

            Dispatcher.Invoke(() =>
            {
                AddMessage("kilo ai", reply, "#0B0C10", "#22D3EE", HorizontalAlignment.Left);
                SetStatus("Done · kilo ai certified widget");
            });
        }
        catch (Exception ex)
        {
            Dispatcher.Invoke(() =>
            {
                AddMessage("kilo ai", $"Error: {ex.Message}", "#1F2937", "#374151", HorizontalAlignment.Left);
                SetStatus("Error · kilo ai widget");
            });
        }
    }

    private static string Escape(string s) => s.Replace("\\", "\\\\").Replace("\"", "\\\"");

    private void AddMessage(string who, string text, string bg, string border, HorizontalAlignment align = HorizontalAlignment.Left)
    {
        _messages.Add(new ChatMessage
        {
            Who = who,
            Text = text,
            Bg = bg,
            Border = border,
            Align = align
        });
    }

    private void SetStatus(string status)
    {
        StatusText.Text = status;
    }
}
