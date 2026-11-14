# Modèles de lecture optique PP-OCRv5 (PaddleOCR)

- `detection.onnx` : PP-OCRv5 mobile, détection des lignes de texte (4,7 Mo).
- `reconnaissance-latin.onnx` : PP-OCRv5 mobile, reconnaissance des écritures latines, accents français compris (8,1 Mo).
- `dictionnaire-latin.txt` : les caractères que le modèle de reconnaissance sait produire, un par ligne.

Modèles de PaddleOCR (PaddlePaddle), licence Apache 2.0, convertis au format ONNX et repris tels quels du dépôt
`PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models`. Ils sont servis avec l'application et exécutés sur l'appareil
(onnxruntime-web, WebAssembly) : aucune image ne quitte le téléphone, aucun téléchargement chez un tiers.
