import { render } from '@/test-utils';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { AddLibraryModal } from './AddLibraryModal';

const renderModal = () => {
  const onAddLibrary = vi.fn();
  render(<AddLibraryModal isOpen onClose={vi.fn()} onAddLibrary={onAddLibrary} isLoading={false} />);
  return { onAddLibrary };
};

describe('AddLibraryModal', () => {
  test('shows the schema message when the name is too short', async () => {
    const { onAddLibrary } = renderModal();

    fireEvent.change(screen.getByTestId('new-library-name'), { target: { value: 'a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(onAddLibrary).not.toHaveBeenCalled();
  });

  test('submits the entered values when the name is long enough', async () => {
    const { onAddLibrary } = renderModal();

    fireEvent.change(screen.getByTestId('new-library-name'), { target: { value: 'My Library' } });
    fireEvent.change(screen.getByTestId('new-library-desc'), { target: { value: 'Papers to read' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(onAddLibrary).toHaveBeenCalledWith('My Library', 'Papers to read', false));
    expect(screen.queryByText('Name is required')).not.toBeInTheDocument();
  });
});
