#!/usr/bin/env python3
"""Build the app dataset from the Google My Maps source.

Inputs (in source-data/):
  - Camping-Across-America.kml: exported table data (names, categories, fields)
  - google-maps-viewer.html: public viewer page (lat/lng geometry)

The KML export from Google omits point geometry, so the coordinates are read
from the public viewer's embedded page data. Rows are matched in order inside
each layer and a hard assertion checks every count before writing.
"""

from __future__ import annotations

import html
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KML_PATH = ROOT / "source-data" / "Camping-Across-America.kml"
VIEWER_PATH = ROOT / "source-data" / "google-maps-viewer.html"
OUT_PATH = ROOT / "src" / "data" / "places.json"
REPORT_PATH = ROOT / "source-data" / "transfer-report.json"

NS = {"k": "http://www.opengis.net/kml/2.2"}

CATEGORIES = [
    {
        "id": "thousand-trails",
        "name": "Thousand Trails",
        "color": "#558B2F",
        "sourceLayers": ["Thousand Trails- Green"],
        "description": "Thousand Trails RV resorts and campgrounds",
    },
    {
        "id": "encore",
        "name": "Encore Parks",
        "color": "#0288D1",
        "sourceLayers": ["Enore parks- Light Blue"],
        "description": "Encore RV resorts across North America",
    },
    {
        "id": "passport-america",
        "name": "Passport America",
        "color": "#E65100",
        "sourceLayers": ["Passport America- Red"],
        "description": "Passport America member campgrounds",
    },
    {
        "id": "passport-winter",
        "name": "Passport Winter Spots",
        "color": "#E65100",
        "sourceLayers": ["Passport Winter spots"],
        "description": "Passport America winter destinations",
    },
    {
        "id": "bass-pro",
        "name": "Bass Pro",
        "color": "#9C27B0",
        "sourceLayers": ["Bass Pro-Purple"],
        "description": "Bass Pro Shops overnight stops",
    },
    {
        "id": "cabelas",
        "name": "Cabela's",
        "color": "#4E342E",
        "sourceLayers": ["Cabela-Black"],
        "description": "Cabela's overnight stops",
    },
    {
        "id": "walmart",
        "name": "Walmart",
        "color": "#3949AB",
        "sourceLayers": ["Walmart- Dark Blue", "Walmart 2- Dark Blue"],
        "description": "Walmart overnight parking (both map layers combined)",
    },
    {
        "id": "cracker-barrel",
        "name": "Cracker Barrel",
        "color": "#FFEA00",
        "sourceLayers": ["Cracker Barrel- Yellow"],
        "description": "Cracker Barrel overnight parking",
    },
    {
        "id": "national-parks",
        "name": "National Parks",
        "color": "#795548",
        "sourceLayers": ["National Parks- Brown"],
        "description": "U.S. National Parks",
    },
]

CATEGORY_BY_LAYER = {
    layer: category["id"]
    for category in CATEGORIES
    for layer in category["sourceLayers"]
}

# Real campground rows in the Google My Maps table that have no map pin, so the
# public viewer has no coordinates for them. They still count as places and are
# placed at their published street address.
PLACES_WITHOUT_GEOMETRY = {
    "Passport America- Red": [
        {
            "name": "J & J's Place at the Springs",
            "city": "Coffee Springs",
            "state": "Alabama",
            "zip": "36318",
            "address": "522 N Mickel St",
            "phone": "(727) 480-1163",
            "lat": 31.1723102,
            "lng": -85.9055203,
        }
    ]
}

US_STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas",
    "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware",
    "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii",
    "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa",
    "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine",
    "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska",
    "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico",
    "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio",
    "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island",
    "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas",
    "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington",
    "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
    "AS": "American Samoa", "GU": "Guam", "MP": "Northern Mariana Islands",
    "PR": "Puerto Rico", "VI": "U.S. Virgin Islands",
}

CA_PROVINCES = {
    "AB": "Alberta", "BC": "British Columbia", "MB": "Manitoba",
    "NB": "New Brunswick", "NL": "Newfoundland and Labrador",
    "NS": "Nova Scotia", "NT": "Northwest Territories", "NU": "Nunavut",
    "ON": "Ontario", "PE": "Prince Edward Island", "QC": "Quebec",
    "SK": "Saskatchewan", "YT": "Yukon Territory",
}

CODE_TO_NAME = {**US_STATES, **CA_PROVINCES}
US_NAME_TO_CODE = {name.lower(): code for code, name in US_STATES.items()}
CA_NAME_TO_CODE = {name.lower(): code for code, name in CA_PROVINCES.items()}
NAME_TO_CODE = {**US_NAME_TO_CODE, **CA_NAME_TO_CODE}
# Common alternate names seen in map fields.
NAME_TO_CODE.update({
    "yukon": "YT",
    "washington dc": "DC",
    "virgin islands": "VI",
    "us virgin islands": "VI",
})


def clean(value: str | None) -> str:
    if not value:
        return ""
    value = re.sub(r"\s+", " ", value).strip()
    return value


def resolve_state(raw: str) -> tuple[str, str, str]:
    """Return (display name, primary code, search text) for a state field."""
    raw = clean(raw)
    if not raw:
        return "", "", ""
    parts = [p.strip() for p in raw.split(",") if p.strip()]
    names: list[str] = []
    codes: list[str] = []
    for part in parts:
        low = part.lower()
        code = ""
        name = ""
        if part.upper() in CODE_TO_NAME and len(part) <= 3:
            code = part.upper()
            name = CODE_TO_NAME[code]
        elif low in NAME_TO_CODE:
            code = NAME_TO_CODE[low]
            name = CODE_TO_NAME.get(code, part)
            if low == "virgin islands":
                name = "U.S. Virgin Islands"
            elif low == "yukon":
                name = "Yukon Territory"
        else:
            name = part
        names.append(name)
        if code:
            codes.append(code)
    display = ", ".join(names)
    primary_code = codes[0] if codes else ""
    # Include every state name and code so multi-state parks match any of them.
    search_bits: list[str] = []
    for name, code in zip(names, codes or [""] * len(names)):
        search_bits.append(name)
        if code:
            search_bits.append(code)
    if not codes:
        for part in parts:
            search_bits.append(part)
    return display, primary_code, " ".join(dict.fromkeys(search_bits))


def split_zip(address: str) -> str:
    match = re.search(r"\b(?:[A-Z]{2}|[A-Z]\d[A-Z])\s+(\d{5}(?:-\d{4})?)\b[^,]*$", address)
    if match:
        return match.group(1)
    match = re.search(r"\b(\d{5}(?:-\d{4})?)\b", address)
    return match.group(1) if match else ""


def split_city_state_segment(segment: str) -> tuple[str, str]:
    """Split a trailing address segment such as 'Austin TX' or 'Austin, TX 78701'."""
    value = clean(segment)
    # Drop trailing ZIP codes and anything after them (zip+4, notes).
    value = re.sub(r"\s+\d{5}(?:-\d{4})?\b.*$", "", value).strip()
    # Handle an incomplete numeric tail such as 'OH 44'.
    leading = re.match(r"^([A-Z]{2})\s+\d+$", value)
    if leading and leading.group(1) in CODE_TO_NAME:
        return "", leading.group(1)
    tokens = value.split()
    if not tokens:
        return "", ""
    last = tokens[-1]
    if last.upper() in CODE_TO_NAME and last.isupper():
        return clean(" ".join(tokens[:-1])), last.upper()
    low = value.lower()
    for alias, code in sorted(NAME_TO_CODE.items(), key=lambda item: -len(item[0])):
        if low.endswith(" " + alias):
            return clean(value[: -(len(alias) + 1)]), code
    # No state token at the end; check whether the segment begins with a code.
    if tokens[0].upper() in CODE_TO_NAME and (len(tokens) == 1 or re.match(r"^\d", tokens[1])):
        return clean(" ".join(tokens[1:])), tokens[0].upper()
    return value, ""


def parse_city_state_from_address(address: str) -> tuple[str, str, str]:
    """Best-effort city/state/ZIP extractor for free-form address strings."""
    address = clean(address)
    if not address:
        return "", "", ""
    stripped = re.sub(r"\s*\([^)]*\)\s*$", "", address).strip()
    parts = [p.strip() for p in stripped.split(",") if p.strip()]
    zip_code = split_zip(stripped)
    city = ""
    state_code = ""

    if len(parts) >= 3:
        _, state_code = split_city_state_segment(parts[-1])
        candidate_index = len(parts) - 2
        # Skip an extra building / PO box chunk if it sits right before the tail.
        while candidate_index > 0 and re.match(
            r"^(P\.?O\.? Box|Building|Suite|Floor|Apt|Unit)\b", parts[candidate_index], re.I
        ):
            candidate_index -= 1
        city, extra_code = split_city_state_segment(parts[candidate_index])
        state_code = state_code or extra_code
    elif len(parts) == 2:
        # Street address followed by "City ST [ZIP]" without a comma before the city.
        city, state_code = split_city_state_segment(parts[-1])
    elif len(parts) == 1:
        city = re.sub(r"\s+\d{5}(?:-\d{4})?\b.*$", "", parts[0]).strip()

    state_name = CODE_TO_NAME.get(state_code, state_code)
    return clean(city), state_name, zip_code


def load_viewer_layers() -> list[dict]:
    raw = VIEWER_PATH.read_text(encoding="utf-8", errors="replace")
    match = re.search(r'var _pageData = ("(?:[^"\\]|\\.)*");', raw, re.S)
    if not match:
        raise RuntimeError("Could not find _pageData in viewer HTML")
    data = json.loads(json.loads(match.group(1)))
    layers = data[1][6]
    return layers


def load_kml_folders() -> tuple[ET.Element, list[ET.Element]]:
    document = ET.parse(KML_PATH).getroot().find("k:Document", NS)
    if document is None:
        raise RuntimeError("KML document missing")
    return document, document.findall("k:Folder", NS)


def data_value(placemark: ET.Element, index: int) -> str:
    values = placemark.findall("k:ExtendedData/k:Data/k:value", NS)
    if index >= len(values) or values[index].text is None:
        return ""
    return clean(html.unescape(values[index].text))


def main() -> None:
    document, folders = load_kml_folders()
    viewer_layers = load_viewer_layers()
    if len(folders) != len(viewer_layers):
        raise RuntimeError(f"Layer mismatch: {len(folders)} KML folders vs {len(viewer_layers)} viewer layers")

    map_name = clean(document.findtext("k:name", namespaces=NS))
    places: list[dict] = []
    report_layers: list[dict] = []
    warnings: list[str] = []

    for folder_index, (folder, viewer_layer) in enumerate(zip(folders, viewer_layers)):
        layer_name = clean(folder.findtext("k:name", namespaces=NS))
        category_id = CATEGORY_BY_LAYER.get(layer_name)
        if not category_id:
            raise RuntimeError(f"No category mapped for layer {layer_name!r}")

        viewer_layer_name = clean(viewer_layer[2])
        if viewer_layer_name != layer_name:
            raise RuntimeError(f"Layer order mismatch at {folder_index}: {layer_name!r} vs {viewer_layer_name!r}")

        all_placemarks = folder.findall("k:Placemark", NS)
        styled = [pm for pm in all_placemarks if pm.find("k:styleUrl", NS) is not None]
        viewer_features = viewer_layer[4][0][6]
        if len(styled) != len(viewer_features):
            raise RuntimeError(
                f"Feature count mismatch in {layer_name!r}: {len(styled)} KML rows vs {len(viewer_features)} viewer rows"
            )

        unstyled = [pm for pm in all_placemarks if pm.find("k:styleUrl", NS) is None]
        extras = PLACES_WITHOUT_GEOMETRY.get(layer_name, [])
        for extra in extras:
            match = next(
                (
                    pm
                    for pm in unstyled
                    if clean(pm.findtext("k:name", namespaces=NS)) == extra["name"]
                ),
                None,
            )
            if match is None:
                raise RuntimeError(f"Expected place without pin missing in {layer_name!r}: {extra['name']}")
            extra_fields = {
                data.get("name", ""): clean(data.findtext("k:value", namespaces=NS) or "")
                for data in match.findall("k:ExtendedData/k:Data", NS)
            }
            if (
                clean(extra_fields.get("City / Town", "")) != extra["city"]
                or clean(extra_fields.get("Zipcode", "")) != extra["zip"]
                or clean(extra_fields.get("State", "")) != extra["state"]
            ):
                raise RuntimeError(f"KML data changed for {extra['name']}: {extra_fields}")
            unstyled.remove(match)

        header_count = len(unstyled)
        layer_report = {
            "sourceLayer": layer_name,
            "category": category_id,
            "sourceRows": len(all_placemarks),
            "nonPlaceHeaderRows": header_count,
            "mappedPlaces": len(styled) + len(extras),
            "colorsInSource": sorted({pm.findtext("k:styleUrl", namespaces=NS) for pm in styled}),
            "emptyCity": 0,
            "emptyState": 0,
        }
        if extras:
            layer_report["placesWithoutPin"] = [extra["name"] for extra in extras]
        if header_count:
            layer_report["headerRows"] = [
                clean(pm.findtext("k:name", namespaces=NS)) or "(blank)" for pm in unstyled
            ]

        for row_index, (placemark, feature) in enumerate(zip(styled, viewer_features)):
            coords = feature[4][4]
            if not (isinstance(coords, list) and len(coords) == 2):
                raise RuntimeError(f"Missing coordinates for {layer_name} row {row_index}")
            lat, lng = float(coords[0]), float(coords[1])
            if not (-90 <= lat <= 90 and -180 <= lng <= 180) or (lat == 0 and lng == 0):
                raise RuntimeError(f"Invalid coordinates for {layer_name} row {row_index}: {coords}")

            kml_name = clean(placemark.findtext("k:name", namespaces=NS))
            raw_values = [
                clean(html.unescape(value.text or ""))
                for value in placemark.findall("k:ExtendedData/k:Data/k:value", NS)
            ]
            fields = {data.get("name", ""): raw_values[i] if i < len(raw_values) else ""
                      for i, data in enumerate(placemark.findall("k:ExtendedData/k:Data", NS))}

            address = ""
            city = ""
            state_raw = ""
            zip_code = ""
            phone = ""
            details: list[list[str]] = []
            display_name = kml_name

            if folder_index == 0:  # Thousand Trails
                display_name = fields.get("unnamed (1)", "")
                state_raw = fields.get("unnamed (2)", "")
                address = fields.get("unnamed (3)", "")
                city = fields.get("unnamed (4)", "")
                zip_code = fields.get("unnamed (5)", "")
                notes = fields.get("unnamed (6)", "")
                if notes:
                    details.append(["Notes", notes])
            elif folder_index == 1:  # Encore
                display_name = kml_name
                state_raw = fields.get("unnamed (1)", "")
                address = fields.get("unnamed (2)", "")
                city = fields.get("unnamed (3)", "")
                zip_code = fields.get("unnamed (4)", "")
            elif folder_index == 2:  # Passport America
                display_name = kml_name
                state_raw = fields.get("State", "")
                city = fields.get("City / Town", "")
                zip_code = fields.get("Zipcode", "")
            elif folder_index == 3:  # Passport Winter spots
                display_name = kml_name
                address = fields.get("Address", "")
                city, state_name, zip_code = parse_city_state_from_address(address)
                state_raw = state_name
                for key in ("Price", "Pets", "Miles from Orlando", "Length of stay"):
                    if fields.get(key):
                        details.append([key, fields[key]])
            elif folder_index in (4, 5):  # Bass Pro / Cabela's
                display_name = "Bass Pro Shops" if folder_index == 4 else "Cabela's"
                state_raw = fields.get("State", "")
                city = fields.get("City", "")
                address = fields.get("Address", "")
                zip_code = split_zip(address)
                phone = fields.get("Phone", "")
            elif folder_index in (6, 7):  # Walmart 1 / Walmart 2
                display_name = "Walmart"
                state_raw = fields.get("State", "")
                raw_address = fields.get("Address", "")
                raw_phone = fields.get("Phone", "")
                marker_name = fields.get("unnamed (1)", "")
                # In the first Walmart layer, 1,978 older rows are shifted one
                # column left: KML name=phone, Address=city, Phone=street.
                if (
                    re.match(r"^\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}$", kml_name)
                    and marker_name.upper() == "WALMART"
                    and "," not in raw_address
                ):
                    city = raw_address
                    address = raw_phone
                    phone = kml_name
                else:
                    city = fields.get("City", "")
                    address = raw_address
                    phone = raw_phone
                    if not city:
                        city, _, _ = parse_city_state_from_address(address)
                if not re.search(r"\d", phone) or phone in {"—", "-", "N/A"}:
                    phone = ""
                zip_code = split_zip(address)
            elif folder_index == 8:  # Cracker Barrel
                display_name = "Cracker Barrel"
                state_raw = fields.get("State", "")
                city = fields.get("City", "")
                address = fields.get("Address", "")
                zip_code = split_zip(address)
                phone = fields.get("Phone", "")
            elif folder_index == 9:  # National Parks
                display_name = kml_name
                state_raw = fields.get("State", "")
                address = fields.get("Address", "")
                parsed_city, _, zip_code = parse_city_state_from_address(address)
                city = parsed_city
            else:
                raise RuntimeError(f"Unhandled folder index {folder_index}")

            state, state_code, state_search = resolve_state(state_raw)
            if not display_name:
                display_name = state or category_id
                warnings.append(f"Blank name in {layer_name} row {row_index}")
            if not city:
                layer_report["emptyCity"] += 1
            if not state:
                layer_report["emptyState"] += 1

            place: dict = {
                "id": f"p{len(places) + 1:04d}",
                "category": category_id,
                "name": display_name,
                "address": clean(address),
                "city": clean(city),
                "state": state,
                "stateCode": state_code,
                "zip": zip_code,
                "phone": clean(phone),
                "lat": round(lat, 7),
                "lng": round(lng, 7),
            }
            if state_search:
                place["stateSearch"] = state_search
            if details:
                place["details"] = details
            # Keep the raw Google layer name for the transfer audit.
            place["_sourceLayer"] = layer_name
            places.append(place)

        for extra in extras:
            state, state_code, state_search = resolve_state(extra["state"])
            lat, lng = float(extra["lat"]), float(extra["lng"])
            if not (-90 <= lat <= 90 and -180 <= lng <= 180) or (lat == 0 and lng == 0):
                raise RuntimeError(f"Invalid coordinates for {extra['name']}: {lat}, {lng}")
            place = {
                "id": f"p{len(places) + 1:04d}",
                "category": category_id,
                "name": extra["name"],
                "address": extra["address"],
                "city": extra["city"],
                "state": state,
                "stateCode": state_code,
                "zip": extra["zip"],
                "phone": extra["phone"],
                "lat": round(lat, 7),
                "lng": round(lng, 7),
            }
            if state_search:
                place["stateSearch"] = state_search
            places.append(place)

        report_layers.append(layer_report)

    total = len(places)
    total_source = sum(layer["sourceRows"] for layer in report_layers)
    mapped_expected = sum(layer["mappedPlaces"] for layer in report_layers)
    if total != mapped_expected:
        raise RuntimeError("Total place count mismatch")
    if total == 0:
        raise RuntimeError("No places extracted")
    if any(layer["emptyState"] for layer in report_layers):
        warnings.append("Some places have no resolved state")

    # Build category metadata with final counts.
    counts = Counter(place["category"] for place in places)
    categories = []
    for category in CATEGORIES:
        entry = {key: category[key] for key in ("id", "name", "color", "description", "sourceLayers")}
        entry["count"] = counts[category["id"]]
        categories.append(entry)
    if sum(category["count"] for category in categories) != total:
        raise RuntimeError("Category counts do not add up")

    # The private audit key is written only to the report, not to the app data.
    for place in places:
        place.pop("_sourceLayer", None)

    output = {
        "meta": {
            "appName": "Camping Across America",
            "sourceMap": map_name,
            "sourceUrl": "https://www.google.com/maps/d/viewer?mid=1AMB5wYCadPjbyFSHz-fttYPKUzDTtHA",
            "totalPlaces": total,
            "categoryCount": len(categories),
            "totalSourceRows": total_source,
            "nonPlaceHeaderRows": total_source - total,
        },
        "categories": categories,
        "places": places,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    report = {
        "totalMappedPlaces": total,
        "totalSourceRowsIncludingHeaders": total_source,
        "nonPlaceRows": total_source - total,
        "placesWithoutGooglePin": [
            {"layer": layer, "name": extra["name"], "city": extra["city"], "state": extra["state"], "zip": extra["zip"]}
            for layer, extras in PLACES_WITHOUT_GEOMETRY.items()
            for extra in extras
        ],
        "categories": [
            {"id": category["id"], "name": category["name"], "color": category["color"], "count": category["count"]}
            for category in categories
        ],
        "layers": report_layers,
        "warnings": warnings,
        "placesWithEmptyCity": sum(1 for place in places if not place["city"]),
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(json.dumps({
        "totalMappedPlaces": total,
        "headerRowsSkipped": total_source - total,
        "categories": [(c["name"], c["count"], c["color"]) for c in categories],
        "emptyCity": report["placesWithEmptyCity"],
        "warnings": warnings,
        "outBytes": OUT_PATH.stat().st_size,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
