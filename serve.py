#!/usr/bin/env python3
"""Lokalny serwer statyczny. Tylko biblioteka standardowa, slucha wylacznie na 127.0.0.1."""
import functools, http.server, os, sys, threading, webbrowser

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
ROOT = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript",
                      ".wasm": "application/wasm", ".onnx": "application/octet-stream"}
    def end_headers(self):
        # cross-origin isolation: wymagane przez watki WASM (tryb awaryjny bez WebGPU)
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def log_message(self, *a): pass

if __name__ == "__main__":
    url = f"http://localhost:{PORT}/"
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=ROOT))
    print(f"Gra: {url}   (Ctrl+C konczy)")
    if "--no-open" not in sys.argv:
        threading.Timer(0.4, webbrowser.open, [url]).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
