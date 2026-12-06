-- Soil moisture sensor (firmware 2.3+): stored with every reading for the History reports.
ALTER TABLE board_readings
  ADD COLUMN soil_pct TINYINT NULL AFTER tank_litres;   -- 0 = dry, 100 = wet, NULL = no reading / no sensor
