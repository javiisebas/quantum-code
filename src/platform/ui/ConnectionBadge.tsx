'use client';

import { useConnection } from '@/platform/room/use-connection';
import { connectionNotice } from '@/platform/ui/connection-notice';
import { ClassnameHelper } from '@/platform/util/classnames';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { BiWifiOff } from 'react-icons/bi';

/**
 * Where live updates are not available the room settles on polling for good. The game works, so
 * after this long the badge stops promising a reconnection that is not coming.
 */
const RECOVERY_MS = 10_000;

/** Floats over the top of the screen, so mounting it anywhere moves nothing. */
export function ConnectionBadge() {
    const connection = useConnection();
    const [recovering, setRecovering] = useState(false);

    useEffect(() => {
        if (connection !== 'polling') {
            setRecovering(connection === 'offline');
            return;
        }
        const timer = window.setTimeout(() => setRecovering(false), RECOVERY_MS);
        return () => window.clearTimeout(timer);
    }, [connection]);

    const notice = connectionNotice(connection, recovering);
    const offline = connection === 'offline';

    return (
        <AnimatePresence>
            {notice && (
                <motion.div
                    key="connection"
                    role="status"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-40 flex justify-center px-5"
                >
                    <span
                        className={ClassnameHelper.join(
                            'inline-flex items-center gap-2 rounded-full bg-gray-950 px-4 py-2 text-sm font-semibold shadow-lg shadow-black/40 ring-1 ring-inset',
                            offline
                                ? 'text-rose-300 ring-rose-400/40'
                                : 'text-amber-300 ring-amber-400/40',
                        )}
                    >
                        {offline ? (
                            <BiWifiOff size={18} aria-hidden="true" />
                        ) : (
                            <span
                                aria-hidden="true"
                                className="size-2 animate-pulse rounded-full bg-current"
                            />
                        )}
                        {notice}
                    </span>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
