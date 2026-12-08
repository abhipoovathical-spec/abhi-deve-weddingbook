import React from 'react';
import { BookOpenCheck, Download, FileSpreadsheet, FileText, Gift, IndianRupee } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const ReportsTab: React.FC = () => {
  const { activeWedding } = useAuth();
  if (!activeWedding) return null;

  const reports = [
    {
      title: '1. Complete Guest List (Excel)',
      desc: 'Full spreadsheet of all guests, addresses, mobile numbers, gift types, values, and verified status.',
      icon: FileSpreadsheet,
      links: [
        { label: 'Download .XLSX', href: `/api/reports/${activeWedding.id}/guests.xlsx`, primary: true },
      ],
    },
    {
      title: '2. Monetary Contribution Report (Excel / PDF)',
      desc: 'Detailed ledger of every verified UPI payment with Payment IDs, Transaction References, and confirmed total.',
      icon: IndianRupee,
      links: [
        { label: 'Download Excel (.XLSX)', href: `/api/reports/${activeWedding.id}/monetary.xlsx`, primary: true },
        { label: 'Download PDF', href: `/api/reports/${activeWedding.id}/monetary.pdf`, primary: false },
      ],
    },
    {
      title: '3. Physical Gift Report (PDF)',
      desc: 'Formatted register of all physical gifts, descriptions, estimated values, and guest details.',
      icon: Gift,
      links: [
        { label: 'Download Physical Gifts PDF', href: `/api/reports/${activeWedding.id}/physical.pdf`, primary: true },
      ],
    },
    {
      title: '4. Complete Wedding Gift Book (Printable Keepsake PDF)',
      desc: 'Botanical heirloom PDF featuring cover page, celebration totals, verified payments, and gift memories.',
      icon: BookOpenCheck,
      links: [
        { label: 'Download Complete Gift Book PDF', href: `/api/reports/${activeWedding.id}/wedding-gift-book.pdf`, primary: true },
      ],
    },
  ];

  return (
    <div className="font-dashboard space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#34372F]">Reports &amp; Downloads</h2>
        <p className="text-xs text-[#77776F]">
          Export clean, printable Excel spreadsheets and PDF keepsake books for{' '}
          <strong className="text-[#34372F]">
            {activeWedding.groom_name} &amp; {activeWedding.bride_name}
          </strong>
          .
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {reports.map((rep) => (
          <div
            key={rep.title}
            className="flex flex-col justify-between rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-sm transition duration-300 hover:border-[#899889] hover:shadow-botanical"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF1EC] text-[#667765]">
                <rep.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-4 text-xl font-bold text-[#34372F]">{rep.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#77776F]">{rep.desc}</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {rep.links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition ${
                    l.primary
                      ? 'bg-[#667765] text-white hover:bg-[#777B55]'
                      : 'border border-[#C5AD82] bg-[#F8F6EF] text-[#34372F] hover:bg-[#F1EEE5]'
                  }`}
                >
                  {l.label.includes('PDF') ? (
                    <FileText className="h-3.5 w-3.5" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {l.label}
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
