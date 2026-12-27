import os
import sys

from games.hellapagos.pack import main


if __name__ == "__main__":
    os.umask(0o077)
    main(sys.argv[1])
