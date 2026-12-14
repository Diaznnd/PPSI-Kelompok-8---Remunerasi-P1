@php
  $stampApproved = $approved ?? false;
  $stampLabel = $label ?? ($stampApproved ? 'DISETUJUI & DISAHKAN' : 'MENUNGGU PENGESAHAN');
  $stampActor = $actor ?? null;
  $stampTime = $timestamp ?? null;
  $stampLogo = $logo ?? \App\Services\PengaturanDokumenService::logoUnandBase64();
  $checkSvg = 'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none"><path d="M3 8.5L6.5 12L13 4.5" stroke="#065f46" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>');
@endphp
@if($stampApproved)
  <table style="width: 100%; border-collapse: collapse; margin: 10px 0; border: 1.5px solid #065f46; background-color: #ecfdf5;">
    <tr>
      @if(!empty($stampLogo))
        <td style="width: 34px; padding: 6px 0 6px 8px; vertical-align: middle;">
          <img src="{{ $stampLogo }}" alt="Logo UNAND" style="width: 28px; height: 28px; object-fit: contain;" />
        </td>
      @endif
      <td style="padding: 6px 8px; vertical-align: middle; font-family: Arial, sans-serif; color: #065f46;">
        <div style="font-size: 8.5pt; font-weight: bold; line-height: 1.2;">
          <img src="{{ $checkSvg }}" alt="" style="width: 9px; height: 9px; vertical-align: middle; margin-right: 3px;" />{{ $stampLabel }}
        </div>
        @if(!empty($stampActor))
          <div style="font-size: 7.5pt; margin-top: 2px; line-height: 1.2;">{{ $stampActor }}</div>
        @endif
        @if(!empty($stampTime))
          <div style="font-size: 7pt; margin-top: 1px; line-height: 1.2;">{{ $stampTime }}</div>
        @endif
      </td>
    </tr>
  </table>
@else
  <div style="margin: 10px 0; padding: 8px; border: 1px dashed #d97706; background-color: #fffbeb; color: #92400e; font-family: Arial, sans-serif; font-size: 8pt; text-align: center;">
    [{{ $stampLabel }}]
  </div>
@endif
