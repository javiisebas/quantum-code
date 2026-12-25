'use client';

import { FOCUS_RING } from '@/platform/ui/Button';
import { useModal } from '@/platform/ui/modal-context';
import { Modal, ModalContent } from '@heroui/react';

export default function ModalComponent() {
    const { isOpen, closeModal, modalContent } = useModal();

    return (
        <Modal
            backdrop="opaque"
            isOpen={isOpen}
            onClose={closeModal}
            // A long body scrolls between its header and its footer. Content that wraps the three in
            // a `<div>` has to make it a flex column, or its body cannot shrink.
            scrollBehavior="inside"
            classNames={{
                base: 'mb-[max(0.25rem,env(safe-area-inset-bottom))] max-h-[calc(100%-1rem-env(safe-area-inset-bottom))] rounded-3xl bg-gray-900 ring-1 ring-inset ring-white/10 sm:mb-16 sm:max-h-[calc(100%-8rem)] [&>div]:min-h-0',
                header: 'pr-14',
                closeButton: `end-2 top-2 flex size-11 items-center justify-center rounded-xl text-gray-300 hover:bg-white/10 hover:text-white active:bg-white/10 ${FOCUS_RING}`,
            }}
        >
            <ModalContent>{modalContent}</ModalContent>
        </Modal>
    );
}
