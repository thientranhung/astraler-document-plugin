// Fixture only: HTTP server settings. Never compiled.
package server

import (
	"net/http"
	"time"
)

// New builds the HTTP server. Reads and writes are cut off after ten seconds.
func New(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr:         addr,
		Handler:      h,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
	}
}
