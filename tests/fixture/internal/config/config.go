package config

import "os"

// Config is filled from the environment.
type Config struct {
	Port         string `envconfig:"ORDERS_PORT" default:"8080"`
	DatabaseURL  string `envconfig:"ORDERS_DATABASE_URL" required:"true"`
	PaymentKey   string `env:"PAYMENT_API_KEY,required"`
	RefundWindow string `envconfig:"ORDERS_REFUND_WINDOW" default:"72h"`
}

func Load() Config {
	c := Config{Port: "8080"}
	if v, ok := os.LookupEnv("ORDERS_PORT"); ok {
		c.Port = v
	}
	c.DatabaseURL = os.Getenv("ORDERS_DATABASE_URL")
	return c
}
