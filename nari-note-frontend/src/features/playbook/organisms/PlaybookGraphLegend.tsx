export function PlaybookGraphLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-brand-secondary-text">
      <span className="flex items-center gap-1.5">
        <span className="w-5 border-t-[1.5px] border-shogi-koma-edge" aria-hidden="true" />
        保存済み
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-5 border-t-[1.5px] border-dashed border-brand-secondary-text" aria-hidden="true" />
        未保存
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-5 border-t-2 border-dashed border-orange-700" aria-hidden="true" />
        条件付き
      </span>
    </div>
  );
}
