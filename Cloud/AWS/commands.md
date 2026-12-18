# **Important Links**
1. https://colab.research.google.com/github/Gurobi/modeling-examples/blob/master/

# **ChatGPT Important Chat**

 1.  Complex OR MILP Companies
 2.  
 
 https://751935016219.signin.aws.amazon.com/console

hello_world123

setting up AWS 
 sudo apt install -y unzip nano
 sudo apt install -y curl
 
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install


aws --version
aws-cli/2.43.7 Python/3.14.10 Linux/5.15.167.4-microsoft-standard-WSL2 exe/x86_64.ubuntu.24
aws login --profile browser-login


configure

aws configure
aws sts get-caller-identity

aws configure --profile supriyo
aws sts get-caller-identity --profile supriyo

# Remove aws configure

aws configure remove

cp ~/.aws/credentials ~/.aws/credentials.bak 2>/dev/null
cp ~/.aws/config ~/.aws/config.bak 2>/dev/null
nano ~/.aws/credentials

nano ~/.aws/config

In nano, press Ctrl+O to save, press Enter to confirm the filename, then press Ctrl+X to exit.

aws configure list
aws sts get-caller-identity

supriyo@SupriyoPC:~$ aws configure list
NAME       : VALUE                    : TYPE             : LOCATION
profile    : <not set>                : None             : None
access_key : ********************     : shared-credentials-file :
secret_key : ********************     : shared-credentials-file :
region     : us-east-1                : config-file      : ~/.aws/config


supriyo@SupriyoPC:~$ aws sts get-caller-identity
{
    "UserId": "AIDA26EWRZUNU7LH23765",
    "Account": "751935016219",
    "Arn": "arn:aws:iam::751935016219:user/Supriyo_c"
}

supriyo@SupriyoPC:~$ lsb_release -a
No LSB modules are available.
Distributor ID: Ubuntu
Description:    Ubuntu 24.04.1 LTS
Release:        24.04
Codename:       noble
supriyo@SupriyoPC:~$

# EC2 > Instances > Launch Instance
Ubuntu 24.04


EC2 Instance
name
os

arch

instance TYPE
key pair

network setting > ssh > my ip

configure storage

File system s3, fsx , efs


public ip > 52.23.236.255

private ip-172-31-24-255.ec2.internal

## AWS cli 

mkdir -p ~/keys
cp /mnt/c/Users/YourWindowsUser/Downloads/your-key.pem ~/keys/
chmod 400 ~/keys/your-key.pem



supriyo@SupriyoPC:~$ ssh -i ~/keys/*.pem ubuntu@*******

## EC2

ls /mnt/c/Users/*/Downloads/fde-lab-key-pair*
cp /mnt/c/Users/ryuga/Downloads/Learning_Artifact/fde-lab-key-pair.pem ~/
chmod 400 ~/fde-lab-key-pair.pem
ssh -i ~/fde-lab-key-pair.pem ubuntu@107.21.240.113




## into the instance 
then update 

sudo apt update

multipass list 
multipass purge

multipass launch --name fde-aws-lab -c 2 -m 2G -d 10G 26.04

PS C:\Users\scl> multipass info fde-aws-lab
Name:           fde-aws-lab
State:          Running
Zone:           zone1
Snapshots:      0
IPv4:           10.97.0.17
Release:        Ubuntu 26.04.1 LTS
Image hash:     28e6cfe70a19 (Ubuntu 26.04 LTS)
CPU(s):         2
Load:           0.41 0.25 0.09
Disk usage:     2.2GiB out of 9.6GiB
Memory usage:   381.4MiB out of 1.9GiB
Mounts:         --

only if multipass hung up > Restart-Service Multipass

multipass set local.privileged-mounts=true

multipass mount C:\Monal\Work\multipass-share fde-aws-lab:/home/ubuntu/shared

multipass info fde-aws-lab

multipass shell fde-aws-lab

sudo apt update (update list of packages)

a -> 12.01
  -> 12.45

sudo apt install -y curl unzip

uname -m > x86_64 (64bit intel or amd)
uname -m > aarch64 (apple silicon)

https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html

curl -fsSL https://awscli.amazonaws.com/v2/install.sh | bash

restart the session

multipass shell fde-aws-lab

aws --version

(path-1)(recommended)

aws configure
IAM > IAM users > monal-admin-fde > Create access key
- cli
- ACCESS key
- SECRET
- REGION

(path-2)
aws login 

aws sts get-caller-identity
{
    "UserId": "AIDAWFANOVW35NV7P6VGY",
    "Account": "423082503607",
    "Arn": "arn:aws:iam::423082503607:user/monal-admin-fde"
}


--------------------- SERVICE-1 (EC2) ---------------
1 : console-search > EC2
2 : launch instance
3 : name
4 : OS + arch
5 : instance-type
6 : key-pair .pem file
7 : network setting (keep default)
  : everywhere (0.0.0.0/0) --> my_ip
8 : storage (8gb / standard)
9 : create instance

3/3 checks passed

ssh -i .pem ubuntu@public-ip-address-of-vm

ssh -i fde-lab-key-pair.pem ubuntu@54.224.98.221
error(windows) : Windows is giving too many users read access to your .pem key file, so SSH refuses to use it.
solution (windows) : 
: icacls fde-lab-key-pair.pem /grant:r "<WHOAMI_OUTPUT>":R
: icacls fde-lab-key-pair.pem /grant:r "desktop-vb94rb1\scl":R
solution (linux) : chmod 400 fde-lab-key-pair.pem

mkdir aws-labs
multipass transfer fde-lab-key-pair.pem fde-aws-lab:/home/ubuntu/aws-labs
cd aws-labs (multipass vm)
ssh -i fde-lab-key-pair.pem ubuntu@54.224.98.221


--------------------- SERVICE-2 (S3) ---------------
Console > S3
create bucket
bucket > work-order-photos > test-image.jpg

s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/test-image.png

bucket > Management tab > Lifecycle rules > Create lifecycle rule
- name the rule
Expire current versions of objects : True (expire after 365 days)
- 30 STANDARD_IA
- 90 GLACIER
- 120 set to expire

aws s3api get-bucket-lifecycle-configuration --bucket fde-lab-kna-m-1-423082503607-us-east-1-an

sudo systemctl restart chrony
sudo chronyc makestep

s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/

BASIC-CLI (S3) :


aws s3 ls # list every buck in your Account
aws s3 ls s3://fde-lab-kna-m-1-423082503607-us-east-1-an/
aws s3 ls s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/

echo "dummy aws fde lab content" > local-test.txt

aws s3 cp local-test.txt s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/local-test.txt

aws s3 cp local-test-2.txt s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/

aws s3 cp local-test-3.txt s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/a.txt


# mv (move, rename)
aws s3 mv s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/a.txt s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/dummy.txt

folder-1 > a.txt
folder-2 > 
mv a.txt ../folder-2/ # move
mv a.txt b.txt # rename

# sync (upload or reflect the changes)
aws s3 sync ./test-folder s3://fde-lab-kna-m-1-423082503607-us-east-1-an/fde-v1-linux-lab-test/
modify any file
aws s3 sync ./test-folder s3://fde-lab-kna-m-1-423082503607-us-east-1-an/fde-v1-linux-lab-test/

# delete
aws s3 rm s3://fde-lab-kna-m-1-423082503607-us-east-1-an/fde-v1-linux-lab-test/ --recursive

aws s3 rm s3://fde-lab-kna-m-1-423082503607-us-east-1-an/work-order-photos/titanic.csv


--------------------- SERVICE-3 (RDS) ---------------

- console bar > RDS > Welcome to Aurora and RDS
- Create with full configuration (right nav bar)
- please refer video for config steps



username : postgres
password : hello123abc
endpoint : fde-lab-rds-postgres-1.csl4geissjya.us-east-1.rds.amazonaws.com
db_name : testrdsfde

https://www.postgresql.org/download/

VS extension : 
DBCODE : DBCode - SQL & Database Client for Postgres, MySQL, MongoDB & more
- add connection

CREATE TABLE IF NOT EXISTS fde_test (
    id INTEGER PRIMARY KEY,
    note TEXT
);

INSERT INTO fde_test VALUES (1, 'HELLO, welcome to FDE CLASS, AWS MODULE');

SELECT * FROM fde_test;

PYTHON : 
uv pip install psycopg2-binary boto3

python 13-12-2026\rds-db-test.py

error : file "./global-bundle.pem
sslrootcert=system

curl -o global-bundle.pem https://amazonaws.com

-------------- DONE ------------------