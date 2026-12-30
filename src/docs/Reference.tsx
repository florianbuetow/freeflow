import { apiNotes } from './apiNotes'
import { useState } from 'react'
import entries from 'virtual:freeflow-reference'
export default function Reference() {
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const rows = entries.filter(
    (item) =>
      item.name.toLowerCase().includes(term) ||
      item.kind.toLowerCase().includes(term) ||
      (!'freeflow'.includes(term) && item.entry.includes(term)),
  )
  return (
    <>
      <p className="docs-lead">
        Search the exports of freeflow, freeflow/ui and freeflow/flow-studio.
        Expand a name to see its import and the declaration generated from this
        build.
      </p>
      <label className="docs-field">
        Find an export
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Freeflow, useNodesState, Handle…"
        />
      </label>
      <output>{rows.length} exports</output>
      {['Component', 'Hook', 'Function', 'Type', 'Value'].map((kind) => {
        const group = rows.filter((item) => item.kind === kind)
        return (
          group.length > 0 && (
            <section key={kind}>
              <h2>{kind === 'Value' ? 'Constants and classes' : kind + 's'}</h2>
              {group.map((item) => (
                <details className="docs-api" key={item.entry + item.name}>
                  <summary>
                    {item.name}
                    <small>{item.entry}</small>
                  </summary>
                  {apiNotes[item.name] && <p>{apiNotes[item.name]}</p>}
                  <pre>
                    <code>
                      {'import ' +
                        (kind === 'Type' ? 'type ' : '') +
                        '{ ' +
                        item.name +
                        " } from '" +
                        item.entry +
                        "'\n\n" +
                        item.declaration}
                    </code>
                  </pre>
                </details>
              ))}
            </section>
          )
        )
      })}
      {!rows.length && <p>No exports match that search.</p>}
    </>
  )
}
