import { useEffect, useState, type FormEvent } from "react";
import type { ChatUserOption } from "../../types/chat.types.js";

interface AddMembersModalProps {
    isOpen: boolean;
    users: ChatUserOption[];
    existingMemberIds: number[];
    onClose: () => void;
    onSubmit: (memberIds: number[]) => Promise<string | null>;
}

export default function AddMembersModal({
    isOpen,
    users,
    existingMemberIds,
    onClose,
    onSubmit
}: AddMembersModalProps) {
    const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setSelectedMemberIds([]);
            setError("");
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const availableUsers = users.filter(user => !existingMemberIds.includes(user.id));

    function toggleMember(userId: number) {
        setSelectedMemberIds(current =>
            current.includes(userId)
                ? current.filter(id => id !== userId)
                : [...current, userId]
        );
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (selectedMemberIds.length === 0) return;

        setIsSubmitting(true);
        setError("");
        try {
            const result = await onSubmit(selectedMemberIds);
            if (result) setError(result);
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl">
                <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-base font-bold text-gray-900">Thêm thành viên</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                        aria-label="Đóng"
                    >
                        ×
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="max-h-60 space-y-1 overflow-y-auto rounded-xl border border-gray-200 p-2">
                        {availableUsers.length === 0 ? (
                            <p className="px-2 py-3 text-xs text-gray-500">
                                Không còn tài khoản nào để thêm vào phòng này.
                            </p>
                        ) : availableUsers.map(user => (
                            <label
                                key={user.id}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-50"
                            >
                                <input
                                    type="checkbox"
                                    checked={selectedMemberIds.includes(user.id)}
                                    onChange={() => toggleMember(user.id)}
                                    className="accent-indigo-600"
                                />
                                <span className="min-w-0">
                                    <span className="block truncate text-sm text-gray-800">
                                        {user.name || user.email}
                                    </span>
                                    {user.name && (
                                        <span className="block truncate text-xs text-gray-500">
                                            {user.email}
                                        </span>
                                    )}
                                </span>
                            </label>
                        ))}
                    </div>

                    {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

                    <button
                        type="submit"
                        disabled={selectedMemberIds.length === 0 || isSubmitting}
                        className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isSubmitting ? "Đang thêm..." : "Thêm vào phòng"}
                    </button>
                </form>
            </div>
        </div>
    );
}
