import { ArrowUpRight, Check, Circle, CircleDot, Download, SlidersHorizontal, Sparkles } from "lucide-react";
import type { ModuleConfig } from "./module-configs";
import styles from "./module-workspace.module.css";

function StateIcon({ state }: Readonly<{ state: string }>) {
  if (state === "done") return <Check size={15} />;
  if (state === "active") return <CircleDot size={15} />;
  return <Circle size={15} />;
}

export function ModuleWorkspace({ config }: Readonly<{ config: ModuleConfig }>) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className="eyebrow">{config.kicker}</span>
          <h1 className="displayTitle">{config.title}</h1>
          <p>{config.description}</p>
        </div>
        <div className={styles.actions}>
          <button type="button" className="secondaryButton"><Download size={16} /> {config.secondaryAction}</button>
          <button type="button" className="primaryButton"><Sparkles size={16} /> {config.primaryAction}</button>
        </div>
      </header>

      <section className={styles.metrics} aria-label="Chỉ số module">
        {config.metrics.map((metric, index) => (
          <article key={metric.label}>
            <span>0{index + 1} · {metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </section>

      <section className={styles.workflow} aria-labelledby={`${config.slug}-workflow-title`}>
        <div className={styles.sectionHeading}>
          <div><span className="eyebrow">Luồng xử lý</span><h2 id={`${config.slug}-workflow-title`}>Từ dữ liệu đến quyết định</h2></div>
          <button type="button"><SlidersHorizontal size={16} /> Cấu hình</button>
        </div>
        <ol>
          {config.workflow.map((step, index) => (
            <li key={step.label} data-state={step.state}>
              <span className={styles.stepIndex}>0{index + 1}</span>
              <i><StateIcon state={step.state} /></i>
              <div><strong>{step.label}</strong><small>{step.detail}</small></div>
              {index < config.workflow.length - 1 ? <b aria-hidden="true" /> : null}
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.dataCard} aria-labelledby={`${config.slug}-table-title`}>
        <div className={styles.sectionHeading}>
          <div>
            <span className="eyebrow">Working set</span>
            <h2 id={`${config.slug}-table-title`}>{config.tableTitle}</h2>
            <p>{config.tableDescription}</p>
          </div>
          <button type="button">Mở toàn bộ <ArrowUpRight size={15} /></button>
        </div>
        <div className={styles.tableWrap}>
          <table>
            <thead><tr>{config.table.headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>
              {config.table.rows.map((row) => (
                <tr key={row.join("-")}>
                  {row.map((cell, index) => <td key={`${cell}-${index}`}>{index === 0 ? <strong>{cell}</strong> : cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <aside className={styles.signal}>
        <span><Sparkles size={17} /> Signal</span>
        <p>{config.signal}</p>
        <button type="button" aria-label="Mở signal"><ArrowUpRight size={17} /></button>
      </aside>
    </div>
  );
}

