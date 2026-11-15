// Fixture service for the astraler-document plugin tests. It is read, never compiled.
package main

import (
	"log"
	"net/http"
	"os"

	"github.com/go-chi/chi/v5"

	"example.com/orders/internal/config"
)

func main() {
	cfg := config.Load()
	r := chi.NewRouter()

	r.Get("/healthz", health)
	r.Route("/v1", func(r chi.Router) {
		r.Get("/orders", listOrders)
		r.Post("/orders", createOrder)
		r.Route("/orders/{id}", func(r chi.Router) {
			r.Get("/", getOrder)
			r.Delete("/", cancelOrder)
		})
		r.Post("/orders/{id}/refund", refundOrder)
	})

	addr := ":" + cfg.Port
	if v := os.Getenv("ORDERS_LISTEN_ADDR"); v != "" {
		addr = v
	}
	log.Fatal(http.ListenAndServe(addr, r))
}

func health(w http.ResponseWriter, r *http.Request)      {}
func listOrders(w http.ResponseWriter, r *http.Request)  {}
func createOrder(w http.ResponseWriter, r *http.Request) {}
func getOrder(w http.ResponseWriter, r *http.Request)    {}
func cancelOrder(w http.ResponseWriter, r *http.Request) {}
func refundOrder(w http.ResponseWriter, r *http.Request) {}
