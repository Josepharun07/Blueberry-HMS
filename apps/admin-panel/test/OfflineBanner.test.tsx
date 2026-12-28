import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OfflineBanner } from '../src/components/common/OfflineBanner';

describe('OfflineBanner', () => {
  it('is hidden while online', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    const { container } = render(<OfflineBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('appears offline and clears when the connection returns', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    render(<OfflineBanner />);
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
    expect(await screen.findByRole('status')).toHaveTextContent('offline');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });
});
