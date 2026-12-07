import { Download, Printer, X } from 'lucide-react';
import {
  DOC_STATUS_META,
  STATUS_META,
  type Registration,
  type RegistrationDocument,
  type SchoolConfig,
} from '../types/ppdb';
import { exportRegistrationProofPdf } from '../lib/exporters';
import { formatDateId } from '../lib/utils';
import { SchoolLogo } from './SchoolLogo';

interface PrintableProofModalProps {
  registration: Registration;
  documents: RegistrationDocument[];
  config: SchoolConfig;
  onClose: () => void;
}

export function PrintableProofModal({
  registration,
  documents,
  config,
  onClose,
}: PrintableProofModalProps) {
  const statusInfo = STATUS_META[registration.status];

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    exportRegistrationProofPdf(registration, config, documents);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 overflow-y-auto flex items-start justify-center p-4 sm:p-6 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Bukti Pendaftaran"
    >
      <div className="w-full max-w-3xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden print-only-sheet">
        {/* Action bar (hidden when printing) */}
        <div className="no-print flex items-center justify-between gap-4 px-6 py-4 bg-slate-50 border-b border-slate-200">
          <p className="text-sm font-semibold text-slate-900 truncate">
            Pratinjau Bukti Pendaftaran · <span className="font-mono-num">{registration.regNumber}</span>
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-brand rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-md transition-colors"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Formal A4 Document Sheet */}
        <div className="p-8 sm:p-10 text-slate-900 bg-white">
          <div className="h-1 w-full bg-brand-static mb-6" />

          {/* Kop Surat */}
          <div className="flex items-center gap-5 pb-4 border-b-2 border-slate-900">
            <SchoolLogo logoData={config.logoData} schoolName={config.schoolName} size="lg" />
            <div className="flex-1 text-center pr-12">
              <p className="text-xs font-semibold tracking-wider text-slate-600 uppercase">
                Panitia Penerimaan Peserta Didik Baru (PPDB)
              </p>
              <h2 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                {config.schoolName}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {config.address}, {config.city}, {config.province} {config.postalCode}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                NPSN {config.npsn} · Telp. {config.phone} · Email: {config.email}
              </p>
            </div>
          </div>

          {/* Document Heading */}
          <div className="text-center my-6">
            <h3 className="text-base font-bold tracking-wide text-brand uppercase">
              {registration.status === 'diterima'
                ? 'Bukti Pendaftaran & Surat Keterangan Diterima'
                : 'Tanda Bukti Pendaftaran Online PPDB'}
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Tahun Ajaran {registration.academicYear || config.academicYear}
            </p>
          </div>

          {/* Key Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border border-slate-300 bg-slate-50 p-4 rounded-md mb-6">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Nomor Pendaftaran</p>
              <p className="font-mono-num text-base font-semibold text-slate-900 mt-0.5">
                {registration.regNumber}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Jalur Penerimaan</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">
                {registration.pathwayName}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Status Pendaftaran</p>
              <p className={`text-sm font-semibold mt-0.5 ${statusInfo.textClass}`}>
                {statusInfo.label}
              </p>
            </div>
          </div>

          {/* Section A: Student */}
          <div className="mb-6">
            <h4 className="text-xs font-bold tracking-wide text-slate-900 bg-slate-100 px-3 py-1.5 uppercase mb-3">
              A. Identitas Calon Peserta Didik
            </h4>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm px-1">
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Nama Lengkap</dt>
                <dd className="font-medium text-right">{registration.fullName}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Jenis Kelamin</dt>
                <dd className="font-medium text-right">
                  {registration.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">NISN</dt>
                <dd className="font-mono-num text-right">{registration.nisn}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">NIK</dt>
                <dd className="font-mono-num text-right">{registration.nik}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Tempat, Tgl Lahir</dt>
                <dd className="text-right">
                  {registration.birthPlace}, {formatDateId(registration.birthDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Agama</dt>
                <dd className="text-right">{registration.religion}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1 sm:col-span-2">
                <dt className="text-slate-500 shrink-0">Alamat Domisili</dt>
                <dd className="text-right">
                  {registration.address}
                  {registration.rtRw ? ` RT/RW ${registration.rtRw}` : ''}
                  {registration.village ? `, ${registration.village}` : ''}
                  {registration.district ? `, Kec. ${registration.district}` : ''}
                  {registration.city ? `, ${registration.city}` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Asal Sekolah</dt>
                <dd className="text-right">{registration.originSchool}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Rata-rata Rapor</dt>
                <dd className="font-mono-num text-right">{registration.reportAvgScore.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Jarak ke Sekolah</dt>
                <dd className="font-mono-num text-right">{registration.distanceKm.toFixed(1)} km</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Kelas Penempatan</dt>
                <dd className="font-semibold text-right">
                  {registration.assignedClass || 'Menunggu penetapan'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Section B: Parents */}
          <div className="mb-6">
            <h4 className="text-xs font-bold tracking-wide text-slate-900 bg-slate-100 px-3 py-1.5 uppercase mb-3">
              B. Identitas Orang Tua / Wali
            </h4>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm px-1">
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Nama Ayah</dt>
                <dd className="font-medium text-right">{registration.fatherName}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Pekerjaan / HP Ayah</dt>
                <dd className="text-right">
                  {registration.fatherJob || '-'} · {registration.fatherPhone || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Nama Ibu</dt>
                <dd className="font-medium text-right">{registration.motherName}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 py-1">
                <dt className="text-slate-500">Pekerjaan / HP Ibu</dt>
                <dd className="text-right">
                  {registration.motherJob || '-'} · {registration.motherPhone || '-'}
                </dd>
              </div>
              {registration.guardianName && (
                <div className="flex justify-between gap-2 border-b border-slate-100 py-1 sm:col-span-2">
                  <dt className="text-slate-500">Wali</dt>
                  <dd className="text-right">
                    {registration.guardianName} · {registration.guardianPhone || '-'}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Section C: Documents */}
          <div className="mb-6">
            <h4 className="text-xs font-bold tracking-wide text-slate-900 bg-slate-100 px-3 py-1.5 uppercase mb-3">
              C. Checklist Dokumen Persyaratan
            </h4>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th className="py-1.5 text-left w-8">No</th>
                  <th className="py-1.5 text-left">Jenis Dokumen</th>
                  <th className="py-1.5 text-left">Berkas Terunggah</th>
                  <th className="py-1.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {documents.length > 0 ? (
                  documents.map((d, i) => (
                    <tr key={d.id} className="border-b border-slate-100">
                      <td className="py-1.5 font-mono-num">{i + 1}</td>
                      <td className="py-1.5 font-medium">{d.docTypeName}</td>
                      <td className="py-1.5 text-slate-600">{d.fileName}</td>
                      <td className={`py-1.5 text-right font-medium ${DOC_STATUS_META[d.status].textClass}`}>
                        {DOC_STATUS_META[d.status].label}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-3 text-center text-slate-500">
                      Belum ada dokumen digital terunggah. Harap membawa berkas fisik asli saat verifikasi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {registration.adminNote && (
            <div className="mb-6 border border-slate-200 bg-slate-50 rounded-md p-3 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Catatan Panitia: </span>
              {registration.adminNote}
            </div>
          )}

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 mt-10 text-xs text-slate-800">
            <div className="text-center">
              <p className="mb-1">Mengetahui,</p>
              <p>Calon Peserta Didik / Orang Tua</p>
              <div className="h-16" />
              <p className="font-semibold underline underline-offset-4">{registration.fullName}</p>
            </div>
            <div className="text-center">
              <p className="mb-1">
                {config.city}, {formatDateId(new Date().toISOString())}
              </p>
              <p>Ketua Panitia PPDB</p>
              <div className="h-16" />
              <p className="font-semibold underline underline-offset-4">
                {config.committeeChairName || 'Panitia PPDB'}
              </p>
              {config.committeeChairNip && (
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                  NIP. {config.committeeChairNip}
                </p>
              )}
            </div>
          </div>

          <p className="mt-8 pt-3 border-t border-slate-200 text-[11px] text-slate-500 text-center">
            Dicetak melalui Portal PPDB Online {config.schoolName} · Tanggal daftar:{' '}
            {formatDateId(registration.createdAt)} · Simpan bukti ini untuk verifikasi dan daftar ulang.
          </p>
        </div>
      </div>
    </div>
  );
}
