import { resolve } from 'node:path'
import ts from 'typescript'
import type { Plugin } from 'vite'

// Use the same entry points that consumers import. Keep compiler work out of the browser.
export function apiReference(): Plugin {
  const moduleId = 'virtual:freeflow-reference'
  return {
    name: 'freeflow-api-reference',
    resolveId(id) {
      if (id === moduleId) return '\0' + id
    },
    load(id) {
      if (id !== '\0' + moduleId) return
      const entries = [
        { path: resolve('src/freeflow/index.ts'), label: 'freeflow' },
        { path: resolve('src/ui/index.ts'), label: 'freeflow/ui' },
        {
          path: resolve('src/flow-studio/index.ts'),
          label: 'freeflow/flow-studio',
        },
      ]
      const program = ts.createProgram(
        entries.map((item) => item.path),
        {
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
          jsx: ts.JsxEmit.ReactJSX,
          strict: true,
          skipLibCheck: true,
        },
      )
      const checker = program.getTypeChecker()
      const reference = entries
        .flatMap(({ path: entryPath, label }) => {
          const file = program.getSourceFile(entryPath)!
          return checker
            .getExportsOfModule(checker.getSymbolAtLocation(file)!)
            .map((exp) => {
              const symbol =
                exp.flags & ts.SymbolFlags.Alias
                  ? checker.getAliasedSymbol(exp)
                  : exp
              const decl = symbol.valueDeclaration ?? symbol.declarations?.[0]
              if (!decl) throw new Error('Missing declaration for ' + exp.name)
              this.addWatchFile(decl.getSourceFile().fileName)
              const type = checker.getTypeOfSymbolAtLocation(symbol, decl)
              const signatures = type
                .getCallSignatures()
                .map((sig) =>
                  checker.signatureToString(
                    sig,
                    decl,
                    ts.TypeFormatFlags.NoTruncation,
                  ),
                )
              const declaration =
                ts.isTypeAliasDeclaration(decl) ||
                ts.isInterfaceDeclaration(decl)
                  ? decl.getText()
                  : signatures.join('\n') ||
                    checker.typeToString(
                      type,
                      decl,
                      ts.TypeFormatFlags.NoTruncation,
                    )
              return {
                name: exp.name,
                entry: label,
                kind: signatures.length
                  ? exp.name.startsWith('use')
                    ? 'Hook'
                    : /^[A-Z]/.test(exp.name)
                      ? 'Component'
                      : 'Function'
                  : symbol.flags & ts.SymbolFlags.Type &&
                      !(symbol.flags & ts.SymbolFlags.Value)
                    ? 'Type'
                    : 'Value',
                declaration,
              }
            })
        })
        .sort((a, b) => a.name.localeCompare(b.name))
      return 'export default ' + JSON.stringify(reference)
    },
  }
}
