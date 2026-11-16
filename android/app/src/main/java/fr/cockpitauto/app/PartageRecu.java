package fr.cockpitauto.app;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * « Partager vers Cockpit » depuis une autre application (galerie, courriel, gestionnaire de fichiers).
 * Les documents reçus (PDF, photos) sont recopiés dans le cache de l'application, puis remis à la page, qui les lit
 * comme un document choisi à la main. Rien ne quitte le téléphone.
 * Le partage peut arriver application fermée (intention de lancement, lue au chargement) ou ouverte (nouvelle
 * intention) : dans les deux cas il attend dans une file jusqu'à ce que la page le réclame (`recuperer`).
 */
@CapacitorPlugin(name = "PartageRecu")
public class PartageRecu extends Plugin {

    private static final long TAILLE_MAX = 60L * 1024 * 1024;
    private static final int NOMBRE_MAX = 20;
    private final List<JSObject> enAttente = new ArrayList<>();

    @Override
    public void load() {
        nettoyer();
        if (getActivity() != null) accueillir(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        accueillir(intent);
    }

    /** La page réclame les documents en attente : ils lui sont remis une seule fois. */
    @PluginMethod
    public void recuperer(PluginCall call) {
        JSArray fichiers = new JSArray();
        synchronized (enAttente) {
            for (JSObject f : enAttente) fichiers.put(f);
            enAttente.clear();
        }
        JSObject r = new JSObject();
        r.put("fichiers", fichiers);
        call.resolve(r);
    }

    private void accueillir(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;
        List<Uri> adresses = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class) : ancienExtra(intent);
            if (u != null) adresses.add(u);
        } else {
            ArrayList<Uri> l = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class) : ancienneListe(intent);
            if (l != null) adresses.addAll(l);
        }
        // Une même intention ne doit pas être relue (rotation de l'écran, retour sur l'application).
        intent.setAction(Intent.ACTION_MAIN);
        int rang = 0;
        for (Uri u : adresses) {
            if (rang >= NOMBRE_MAX) break;
            JSObject f = recopier(u, rang++);
            if (f != null) synchronized (enAttente) { enAttente.add(f); }
        }
        if (!enAttente.isEmpty()) notifyListeners("recu", new JSObject(), true);
    }

    @SuppressWarnings("deprecation")
    private Uri ancienExtra(Intent intent) { return intent.getParcelableExtra(Intent.EXTRA_STREAM); }

    @SuppressWarnings("deprecation")
    private ArrayList<Uri> ancienneListe(Intent intent) { return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM); }

    private File dossier() {
        File d = new File(getContext().getCacheDir(), "partages");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** Les copies de plus d'un jour sont retirées : la page les a lues depuis longtemps. */
    private void nettoyer() {
        File[] l = dossier().listFiles();
        if (l == null) return;
        long limite = System.currentTimeMillis() - 24L * 3600 * 1000;
        for (File f : l) if (f.lastModified() < limite) f.delete();
    }

    private JSObject recopier(Uri u, int rang) {
        String nom = null;
        try (Cursor c = getContext().getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) nom = c.getString(0);
        } catch (Exception ignore) {
            // Nom introuvable : la page s'en passe.
        }
        if (nom == null && "file".equals(u.getScheme()) && u.getPath() != null) nom = new File(u.getPath()).getName();
        String type = getContext().getContentResolver().getType(u);
        File sortie = new File(dossier(), System.currentTimeMillis() + "-" + rang + ".bin");
        long total = 0;
        try (InputStream in = getContext().getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(sortie)) {
            if (in == null) return null;
            byte[] tampon = new byte[16384];
            int n;
            while ((n = in.read(tampon)) != -1) {
                total += n;
                if (total > TAILLE_MAX) throw new Exception("trop grand");
                out.write(tampon, 0, n);
            }
        } catch (Exception e) {
            sortie.delete();
            return null;
        }
        JSObject f = new JSObject();
        f.put("chemin", sortie.getAbsolutePath());
        f.put("nom", nom != null ? nom : "");
        f.put("type", type != null ? type : "");
        return f;
    }
}
