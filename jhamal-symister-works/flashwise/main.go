// Flashwise desktop launcher — Drawn by Jhamal Symister
// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.
//
// Serves the embedded Flashwise webapp on 127.0.0.1 only and opens it in
// the default browser. No data leaves the machine; decks save in the
// browser's local storage for this local address.
package main

import (
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"os/exec"
	"runtime"
)

//go:embed index.html
var indexHTML []byte

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(indexHTML)
	})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		fmt.Println("Flashwise could not start:", err)
		fmt.Println("Press Enter to close.")
		fmt.Scanln()
		return
	}
	url := "http://" + ln.Addr().String() + "/"
	fmt.Println("Flashwise — Drawn by Jhamal Symister")
	fmt.Println("Running locally at", url)
	fmt.Println("Your decks stay on this computer. Close this window to stop Flashwise.")
	openBrowser(url)
	http.Serve(ln, mux)
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	cmd.Start()
}
