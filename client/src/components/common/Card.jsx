export function Card({ children, className = '' }) {
  return (
    <div
      className={`rounded-xl border border-[#E5EAF2] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={`border-b border-[#EEF2F7] px-5 py-4 ${className}`}>{children}</div>;
}

export function CardBody({ children, className = '' }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

export function CardFooter({ children, className = '' }) {
  return (
    <div className={`border-t border-[#EEF2F7] bg-[#F8FAFD] px-5 py-3 rounded-b-xl ${className}`}>
      {children}
    </div>
  );
}
