import React from "react";

const WORKFLOW_CARDS = [
  {
    time: "08:30 AM • Classroom",
    title: "Teachers Mark Attendance",
    desc: "Class teachers record morning attendance in seconds; principals see live campus totals immediately.",
  },
  {
    time: "11:15 AM • Accounts Desk",
    title: "Fees & Receipts Automated",
    desc: "Online or desk fee payments generate instant digital receipts and update pending dues automatically.",
  },
  {
    time: "04:00 PM • Parent Updates",
    title: "Notices & Study Materials",
    desc: "Teachers upload worksheets and the school office sends notices with acknowledgement tracking.",
  },
];

export function WorkflowsSection() {
  return (
    <section className="border-t border-[#E5E7F2] bg-[#F8F9FF] py-16 dark:border-[#29304D] dark:bg-[#0B0E23] sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Real Schools. Real Workflows.
          </h2>
          <p className="mt-3 text-base text-[#475569] dark:text-[#A5B0C8]">
            See how everyday campus tasks flow smoothly across departments with ScholoNix.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {WORKFLOW_CARDS.map((card) => (
            <div
              key={card.title}
              className="rounded-[20px] border border-[#E5E7F2] bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#DDD6FE] hover:shadow-md dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-[#7200FF] dark:text-[#A78BFA]">
                {card.time}
              </span>
              <h3 className="mt-2.5 text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                {card.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
