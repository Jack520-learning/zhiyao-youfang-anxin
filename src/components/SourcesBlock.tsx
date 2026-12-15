import { FileCheck2, Info } from "lucide-react";
import { sourcesFor } from "../lib/riskEngine";
import { tr } from "../lib/i18n";

export function SourcesBlock({ sourceIds }: { sourceIds: string[] }) {
  const sources = sourcesFor(sourceIds);
  if (!sources.length) {
    return (
      <div className="notice warm">
        <Info size={20} aria-hidden="true" />
        {tr("这条回答没有足够来源，系统不会继续给出具体用药动作。")}
      </div>
    );
  }
  return (
    <div className="source-list" aria-label={tr("回答依据")}>
      {sources.map((source) => (
        <div className="source-item" key={source.id}>
          <strong>
            <FileCheck2 size={14} aria-hidden="true" />{" "}
            {tr(source.title)}
          </strong>
          <span>{tr(source.excerpt)}</span>
          {!source.reviewed ? (
            <span>{tr("整理资料，尚未完成医药专业审核")}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
