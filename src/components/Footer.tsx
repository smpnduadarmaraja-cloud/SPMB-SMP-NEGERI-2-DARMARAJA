import { useApp } from '../context/AppContext';
import { SchoolLogo } from './SchoolLogo';

export function Footer() {
  const { config, setActivePage } = useApp();

  const go = (page: 'home' | 'register' | 'status' | 'announcement' | 'admin') => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="no-print border-t border-slate-200 bg-slate-50 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3">
              <SchoolLogo logoData={config.logoData} schoolName={config.schoolName} size="md" />
              <div>
                <p className="font-display text-lg font-semibold text-slate-900">
                  {config.schoolName}
                </p>
                <p className="text-xs text-slate-500">
                  Jenjang {config.educationLevel} · NPSN {config.npsn} · {config.accreditation}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-md">
              {config.address}, {config.city}, {config.province} {config.postalCode}.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold text-slate-900 tracking-wide mb-3">
              Layanan PPDB
            </h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <button type="button" onClick={() => go('home')} className="hover:text-slate-950 cursor-pointer">
                  Informasi & Persyaratan
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('register')} className="hover:text-slate-950 cursor-pointer">
                  Formulir Pendaftaran
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('status')} className="hover:text-slate-950 cursor-pointer">
                  Status & Cetak Bukti
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('announcement')} className="hover:text-slate-950 cursor-pointer">
                  Pengumuman Seleksi
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('admin')} className="hover:text-slate-950 cursor-pointer">
                  Halaman Panitia
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold text-slate-900 tracking-wide mb-3">
              Sekretariat Panitia
            </h3>
            <dl className="space-y-1.5 text-sm text-slate-600">
              <div>
                <dt className="inline text-slate-500">Jam Layanan: </dt>
                <dd className="inline">{config.serviceHours}</dd>
              </div>
              <div>
                <dt className="inline text-slate-500">Telepon: </dt>
                <dd className="inline font-mono-num">{config.phone}</dd>
              </div>
              <div>
                <dt className="inline text-slate-500">WhatsApp: </dt>
                <dd className="inline font-mono-num">{config.whatsapp}</dd>
              </div>
              <div>
                <dt className="inline text-slate-500">Email: </dt>
                <dd className="inline">{config.email}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} Panitia PPDB {config.schoolName}. Tahun Ajaran{' '}
            {config.academicYear}.
          </p>
          <p>Seluruh informasi pendaftaran dapat diakses secara terbuka dan gratis.</p>
        </div>
      </div>
    </footer>
  );
}
