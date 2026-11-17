# Pages couchées et à l'envers : chaque rendu PNG d'un dossier est tourné d'un quart de tour à gauche (~g), d'un demi-tour
# (~r) et d'un quart de tour à droite (~d), puis passé à degrader.py comme les autres :
#   python3 tourner-rendus.py <rendus> <sortie>   puis   python3 degrader.py <sortie> <photos> net,perspective,habitacle-soir
# La vérité d'un fichier « x~g » est celle de « x ».
import os, sys
from PIL import Image

entree, sortie = sys.argv[1], sys.argv[2]
os.makedirs(sortie, exist_ok=True)
for nom in sorted(os.listdir(entree)):
    if not nom.endswith('.png'):
        continue
    image = Image.open(os.path.join(entree, nom)).convert('RGB')
    for angle, suffixe in [(90, 'g'), (180, 'r'), (270, 'd')]:
        image.rotate(angle, expand=True, fillcolor=(255, 255, 255)).save(os.path.join(sortie, f'{nom[:-4]}~{suffixe}.png'))
print('ok')
