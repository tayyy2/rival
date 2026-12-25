src=open('@TOOLS@/bl/sculpt_dump.py').read(); exec(src[:src.index("dump('skull'")])
dump('skull_s',skull,(-.10,-.13,-.14),(.10,.13,.13),.0040,800); dump('skull_m',skull,(-.10,-.13,-.14),(.10,.13,.13),.0034,1300); print('OK')
