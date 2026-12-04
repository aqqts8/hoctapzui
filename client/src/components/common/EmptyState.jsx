export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D8E1EE] bg-white px-6 py-12 text-center"
    >
      {Icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5EAF2] bg-[#F4F7FC] text-[#64748B]">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-[#475569]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
