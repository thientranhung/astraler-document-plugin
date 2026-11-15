// Fixture only: the same service's admin surface, registered with gin and net/http so the
// go-routes extractor is exercised on every style it claims to read. Never compiled.
package admin

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func Register(r *gin.Engine, mux *http.ServeMux) {
	admin := r.Group("/admin")
	admin.GET("/stats", stats)
	reports := admin.Group("/reports")
	reports.POST("/:id/rerun", rerun)

	mux.HandleFunc("GET /internal/metrics", metrics)
	mux.HandleFunc("/internal/debug", debug)
}
