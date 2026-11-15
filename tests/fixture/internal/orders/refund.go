// Fixture only: the rules behind cancel and refund. Never compiled.
package orders

import (
	"errors"
	"time"
)

type Status string

const (
	StatusPending   Status = "pending"
	StatusPaid      Status = "paid"
	StatusRefunded  Status = "refunded"
	StatusCancelled Status = "cancelled"
)

// DefaultRefundWindow applies when the refund window setting is empty.
const DefaultRefundWindow = 72 * time.Hour

var (
	ErrNotFound           = errors.New("ERR-3: order not found")
	ErrRefundWindowClosed = errors.New("ERR-4: refund window closed")
	ErrAlreadyCancelled   = errors.New("ERR-5: order already cancelled")
)

type Order struct {
	ID         string
	Status     Status
	TotalCents int64
	PaidAt     time.Time
}

// Cancel moves a pending order to cancelled. A paid order has to be refunded instead.
func Cancel(o *Order) error {
	if o.Status == StatusCancelled {
		return ErrAlreadyCancelled
	}
	if o.Status != StatusPending {
		return errors.New("only a pending order can be cancelled")
	}
	o.Status = StatusCancelled
	return nil
}

// Refund checks the window and the amount, then marks the order refunded.
// There is no retry: the caller gets the error and decides what to do.
func Refund(o *Order, amountCents int64, now time.Time, window time.Duration) error {
	if o.Status != StatusPaid {
		return errors.New("only a paid order can be refunded")
	}
	if now.Sub(o.PaidAt) > window {
		return ErrRefundWindowClosed
	}
	if amountCents > o.TotalCents {
		return errors.New("refund exceeds the order total")
	}
	o.Status = StatusRefunded
	return nil
}
