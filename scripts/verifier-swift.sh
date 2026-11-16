#!/usr/bin/env bash
# Contrôle de syntaxe du code Swift de l'iPhone sans Mac (analyseur tree-sitter-swift, dans un environnement Python
# jetable). Ne remplace pas une compilation par Xcode : les noms d'API et les types ne sont pas vérifiés.
#   bash scripts/verifier-swift.sh
set -euo pipefail
racine="$(cd "$(dirname "$0")/.." && pwd)"
env="${TMPDIR:-/tmp}/cockpit-verifier-swift"
[ -x "$env/bin/python" ] || { python3 -m venv "$env" && "$env/bin/pip" install -q tree-sitter tree-sitter-swift; }
cd "$racine"
git ls-files 'ios/*.swift' | xargs "$env/bin/python" -I -c '
import sys, tree_sitter_swift as tss
from tree_sitter import Language, Parser
p = Parser(Language(tss.language()))
fautes = 0
for f in sys.argv[1:]:
    erreurs = []
    def parcourir(n):
        if n.type == "ERROR" or n.is_missing: erreurs.append(n)
        for c in n.children: parcourir(c)
    parcourir(p.parse(open(f, "rb").read()).root_node)
    for e in erreurs: print(f"{f}:{e.start_point[0] + 1}:{e.start_point[1] + 1} : syntaxe incorrecte")
    fautes += len(erreurs)
print(f"{len(sys.argv) - 1} fichiers Swift, {fautes} faute(s) de syntaxe")
sys.exit(1 if fautes else 0)
'
