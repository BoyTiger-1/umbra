"""Monthly normals 1991-2020 for each city's main station, from NOAA NCEI (public domain).
    python3 pipeline/climate.py > app/data/climate.json
"""
import json, sys, urllib.request
ST = {"austin": "USW00013958", "phoenix": "USW00023183", "houston": "USW00012960", "atlanta": "USW00013874", "philadelphia": "USW00013739", "seattle": "USW00024233"}
U = "https://www.ncei.noaa.gov/access/services/data/v1?dataset=normals-monthly-1991-2020&stations={}&format=json&dataTypes=MLY-PRCP-NORMAL,MLY-TMAX-NORMAL,MLY-TMIN-NORMAL&includeStationName=true"
out = {}
for c, s in ST.items():
    d = json.load(urllib.request.urlopen(U.format(s), timeout=60))
    col = lambda k: [float(r[k]) for r in d]
    out[c] = dict(station=d[0]["NAME"], rain=col("MLY-PRCP-NORMAL"), tmax=col("MLY-TMAX-NORMAL"), tmin=col("MLY-TMIN-NORMAL"))
json.dump({"source": "NOAA NCEI, U.S. Climate Normals 1991-2020 (public domain)", "cities": out}, sys.stdout)
