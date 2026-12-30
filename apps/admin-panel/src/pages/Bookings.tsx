import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api/http';
import type { Booking } from '../types/booking.types';
import { bookingActions } from '../lib/api/bookings';
import { BookingDetailsModal } from '../components/bookings/BookingDetailsModal';
import { PaymentModal } from '../components/bookings/PaymentModal';
import { InvoiceModal } from '../components/bookings/InvoiceModal';
import { CreateBookingModal } from '../components/bookings/CreateBookingModal';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { StatusChip, bookingStatusLabel } from '../components/common/StatusChip';

export function Bookings() {
  const queryClient = useQueryClient();
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [invoiceBookingId, setInvoiceBookingId] = useState<string | null>(null);

  const { data: bookings, isLoading, error } = useQuery({
    queryKey: ['bookings'],
    queryFn: async () => {
      const response = await apiFetch('/api/v1/bookings');
      if (!response.ok) throw new Error('Failed to fetch bookings');
      return response.json() as Promise<Booking[]>;
    },
    refetchOnMount: 'always',
  });

  const checkInMutation = useMutation({
    mutationFn: bookingActions.checkIn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      setActionLoading(null);
    },
    onError: (error: Error) => {
      alert(`Check-in failed: ${error.message}`);
      setActionLoading(null);
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: bookingActions.checkOut,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      setActionLoading(null);
    },
    onError: (error: Error) => {
      alert(`Check-out failed: ${error.message}`);
      setActionLoading(null);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: bookingActions.confirm,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      setActionLoading(null);
    },
    onError: (error: Error) => {
      alert(`Confirmation failed: ${error.message}`);
      setActionLoading(null);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: bookingActions.cancel,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      setActionLoading(null);
    },
    onError: (error: Error) => {
      alert(`Cancellation failed: ${error.message}`);
      setActionLoading(null);
    },
  });

  const handleCheckIn = (id: string) => {
    if (confirm('Check in this guest?')) {
      setActionLoading(id);
      checkInMutation.mutate(id);
    }
  };

  const handleCheckOut = (id: string) => {
    if (confirm('Check out this guest? This will finalize the booking.')) {
      setActionLoading(id);
      checkOutMutation.mutate(id);
    }
  };

  const handleConfirm = (id: string, confirmationNumber: string) => {
    if (confirm(`Confirm reservation request ${confirmationNumber}?`)) {
      setActionLoading(id);
      confirmMutation.mutate(id);
    }
  };

  const handleCancel = (id: string, confirmationNumber: string) => {
    if (confirm(`Cancel booking ${confirmationNumber}? This action cannot be undone.`)) {
      setActionLoading(id);
      cancelMutation.mutate(id);
    }
  };

  const handleRecordPayment = (booking: Booking) => {
    setSelectedBooking(booking);
    setIsPaymentModalOpen(true);
  };

  const handlePaymentRecorded = () => {
    queryClient.invalidateQueries({ queryKey: ['bookings'] });
  };

  if (isLoading) {
    return <PageSkeleton variant="list" label="Loading reservations" />;
  }

  if (error) {
    return (
      <div className="page">
        <div className="banner-error" role="alert">
          Reservations could not be loaded. {(error as Error).message}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Reservation management</div>
          <h1 className="page-title">Reservations</h1>
          <p className="page-lead">Open a stay to settle the folio. The list is for finding the guest.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
          New reservation
        </button>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="min-w-full divide-y divide-[color:var(--line)]">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Confirmation
              </th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Guest
              </th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Room
              </th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Check-in / Check-out
              </th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Status
              </th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Payment
              </th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Total
              </th>
              <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {bookings?.map((booking) => (
              <tr key={booking.id} className="hover:bg-gray-50">
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                  {booking.confirmationNumber}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <div className="text-sm font-medium text-gray-900">
                    {booking.guest.firstName} {booking.guest.lastName}
                  </div>
                  <div className="text-sm text-gray-500">{booking.guest.phone}</div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <div className="text-sm font-medium text-gray-900">
                    Room {booking.room.roomNumber}
                  </div>
                  <div className="text-sm text-gray-500">{booking.room.type}</div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-900">{booking.checkInDate}</div>
                  <div className="text-sm text-gray-500">{booking.checkOutDate}</div>
                  <div className="text-xs text-gray-500">{booking.numberOfNights} nights</div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <StatusChip value={booking.status} label={bookingStatusLabel(booking.status)} />
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <StatusChip value={booking.paymentStatus} />
                  <div className="text-xs text-gray-500 mt-1">
                    ₹{booking.paidAmount} / ₹{booking.totalAmount}
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                  ₹{booking.totalAmount}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                  <div className="flex flex-col gap-1 items-end">
                    <div className="flex items-center gap-3">
                      <Link to={`/reservations/${booking.id}`} className="text-link">
                        View
                      </Link>
                      <button
                        onClick={() => setInvoiceBookingId(booking.id)}
                        className="text-link"
                      >
                        Bill
                      </button>
                      {booking.paymentStatus !== 'PAID' && booking.status !== 'CANCELLED' && (
                        <button 
                          onClick={() => handleRecordPayment(booking)}
                          className="font-semibold text-green-700 underline underline-offset-4 hover:text-green-900"
                        >
                          Payment
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {booking.status === 'PENDING' && (
                        <button
                          onClick={() => handleConfirm(booking.id, booking.confirmationNumber)}
                          disabled={actionLoading === booking.id}
                          className="font-semibold text-green-700 underline underline-offset-4 hover:text-green-900 disabled:opacity-50"
                        >
                          {actionLoading === booking.id ? 'Processing...' : 'Confirm request'}
                        </button>
                      )}
                      {booking.status === 'CONFIRMED' && (
                        <button 
                          onClick={() => handleCheckIn(booking.id)}
                          disabled={actionLoading === booking.id}
                          className="font-semibold text-green-700 underline underline-offset-4 hover:text-green-900 disabled:opacity-50"
                        >
                          {actionLoading === booking.id ? 'Processing...' : 'Check In'}
                        </button>
                      )}
                      {booking.status === 'CHECKED_IN' && (
                        <button 
                          onClick={() => handleCheckOut(booking.id)}
                          disabled={actionLoading === booking.id}
                          className="text-link disabled:opacity-50"
                        >
                          {actionLoading === booking.id ? 'Processing...' : 'Check Out'}
                        </button>
                      )}
                      {(booking.status === 'PENDING' || booking.status === 'CONFIRMED' || booking.status === 'CHECKED_IN') && (
                        <button 
                          onClick={() => handleCancel(booking.id, booking.confirmationNumber)}
                          disabled={actionLoading === booking.id}
                          className="font-semibold text-red-700 underline underline-offset-4 hover:text-red-900 disabled:opacity-50"
                        >
                          {actionLoading === booking.id ? 'Processing...' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {bookings?.length === 0 && (
        <div className="empty-state">No reservations yet. Create one when a guest asks for a room.</div>
      )}

      <BookingDetailsModal
        booking={selectedBooking}
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
      />

      <CreateBookingModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['bookings'] })}
      />

      <InvoiceModal
        bookingId={invoiceBookingId}
        isOpen={invoiceBookingId !== null}
        onClose={() => setInvoiceBookingId(null)}
      />

      <PaymentModal
        booking={selectedBooking}
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        onPaymentRecorded={handlePaymentRecorded}
      />
    </div>
  );
}
