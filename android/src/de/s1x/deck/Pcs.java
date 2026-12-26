package de.s1x.deck;

import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The PCs this phone is paired with, the one used last comes first. */
class Pcs {
    static class Pc {
        String name = "PC", token = "", host = "";
        boolean own; // the user chose the name

        void call(String text) { if (!text.trim().isEmpty()) { name = text.trim(); own = true; } }
    }

    final List<Pc> all = new ArrayList<>();
    final SharedPreferences prefs;
    String connected = "";

    Pcs(SharedPreferences prefs) { this.prefs = prefs; }

    static Pcs load(SharedPreferences prefs) {
        Pcs p = new Pcs(prefs);
        try {
            JSONArray list = new JSONArray(prefs.getString("pcs", "[]"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                Pc pc = new Pc();
                pc.name = o.getString("name"); pc.token = o.getString("token"); pc.host = o.getString("host"); pc.own = o.getBoolean("own");
                p.all.add(pc);
            }
        } catch (JSONException e) { p.all.clear(); }
        String before = prefs.getString("token", ""); // up to version 1.1 there was only one
        if (p.all.isEmpty() && !before.isEmpty()) { p.used(before, prefs.getString("host", "")); p.connected = ""; }
        return p;
    }

    void save() {
        JSONArray list = new JSONArray();
        try { for (Pc pc : all) list.put(new JSONObject().put("name", pc.name).put("token", pc.token).put("host", pc.host).put("own", pc.own)); }
        catch (JSONException e) { throw new IllegalStateException(e); }
        prefs.edit().putString("pcs", list.toString()).remove("token").apply();
    }

    Pc now() { for (Pc pc : all) if (pc.token.equals(connected)) return pc; return null; }

    void used(String token, String host) {
        connected = token;
        Pc pc = now();
        if (pc == null) { pc = new Pc(); pc.token = token; }
        if (!host.equals("127.0.0.1")) pc.host = host;
        all.remove(pc);
        all.add(0, pc);
        save();
    }

    synchronized String names() {
        JSONArray list = new JSONArray();
        try { for (Pc pc : new ArrayList<>(all)) list.put(new JSONObject().put("name", pc.name).put("now", pc.token.equals(connected))); }
        catch (JSONException e) { throw new IllegalStateException(e); }
        return list.toString();
    }
}
